package main

import (
	"crypto/hmac"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const maxFile = 200 << 20

var safePath = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]*(/[A-Za-z0-9][A-Za-z0-9._-]*)+$`)

func (s *server) storageRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /storage/v1/object/upload/sign/{object...}", s.adminOnly(s.signUpload))
	mux.HandleFunc("PUT /storage/v1/object/upload/sign/{object...}", s.signedUpload)
	mux.HandleFunc("POST /storage/v1/object/sign/{object...}", s.adminOnly(s.signRead))
	mux.HandleFunc("GET /storage/v1/object/sign/{object...}", s.signedRead)
	mux.HandleFunc("GET /storage/v1/object/authenticated/{object...}", s.adminOnly(s.serve))
	mux.HandleFunc("POST /storage/v1/object/copy", s.adminOnly(s.copyObject))
	mux.HandleFunc("POST /storage/v1/object/{object...}", s.adminOnly(s.upload))
	mux.HandleFunc("DELETE /storage/v1/object/{object...}", s.adminOnly(s.deleteObject))
}

func (s *server) signUpload(w http.ResponseWriter, r *http.Request) {
	object := r.PathValue("object")
	token, err := s.objectToken(object, "upload", 2*time.Hour)
	if err != nil || !safePath.MatchString(object) {
		storageError(w, 400, "invalid path")
		return
	}
	writeJSON(w, 200, map[string]any{"url": "/object/upload/sign/" + object + "?token=" + url.QueryEscape(token), "token": token})
}

func (s *server) signedUpload(w http.ResponseWriter, r *http.Request) {
	if !s.tokenFits(r, "upload") {
		storageError(w, 403, "invalid signature")
		return
	}
	body, contentType := io.Reader(r.Body), r.Header.Get("Content-Type")
	if strings.HasPrefix(contentType, "multipart/") {
		parts, err := r.MultipartReader()
		if err != nil {
			storageError(w, 400, "could not read the file")
			return
		}
		body = nil
		for {
			part, err := parts.NextPart()
			if err != nil {
				break
			}
			if part.FileName() != "" {
				body, contentType = part, part.Header.Get("Content-Type")
				break
			}
		}
	}
	s.store(w, r.PathValue("object"), contentType, body)
}

func (s *server) upload(w http.ResponseWriter, r *http.Request) {
	s.store(w, r.PathValue("object"), r.Header.Get("Content-Type"), r.Body)
}

func (s *server) store(w http.ResponseWriter, object, contentType string, body io.Reader) {
	if !safePath.MatchString(object) || body == nil {
		storageError(w, 400, "invalid upload")
		return
	}
	data, err := io.ReadAll(io.LimitReader(body, maxFile))
	if err == nil {
		err = s.save(object, contentType, data)
	}
	if err != nil {
		storageError(w, 500, "could not keep the file")
		return
	}
	writeJSON(w, 200, map[string]any{"Key": object, "Id": object})
}

func (s *server) save(object, contentType string, data []byte) error {
	path := filepath.Join(s.files, filepath.FromSlash(object))
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	if err := os.WriteFile(path+".type", []byte(contentType), 0o600); err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o600)
}

func (s *server) signRead(w http.ResponseWriter, r *http.Request) {
	object := r.PathValue("object")
	var in struct {
		ExpiresIn int      `json:"expiresIn"`
		Paths     []string `json:"paths"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&in)
	if in.Paths != nil {
		s.signMany(w, object, in.Paths, in.ExpiresIn)
		return
	}
	if _, err := os.Stat(filepath.Join(s.files, filepath.FromSlash(object))); err != nil || !safePath.MatchString(object) {
		storageError(w, 404, "Object not found")
		return
	}
	token, err := s.objectToken(object, "read", time.Duration(max(in.ExpiresIn, 60))*time.Second)
	if err != nil {
		storageError(w, 500, "could not sign")
		return
	}
	writeJSON(w, 200, map[string]any{"signedURL": "/object/sign/" + object + "?token=" + url.QueryEscape(token)})
}

// signMany answers for a whole list the way Supabase does: one entry per path,
// with an error instead of a link for a file that is not there.
func (s *server) signMany(w http.ResponseWriter, bucket string, paths []string, seconds int) {
	out := make([]map[string]any, 0, len(paths))
	for _, path := range paths {
		object := bucket + "/" + path
		token, err := s.objectToken(object, "read", time.Duration(max(seconds, 60))*time.Second)
		if _, missing := os.Stat(filepath.Join(s.files, filepath.FromSlash(object))); err != nil || missing != nil || !safePath.MatchString(object) {
			out = append(out, map[string]any{"path": path, "error": "Either the object does not exist or you do not have access to it", "signedURL": nil})
			continue
		}
		out = append(out, map[string]any{"path": path, "error": nil, "signedURL": "/object/sign/" + object + "?token=" + url.QueryEscape(token)})
	}
	writeJSON(w, 200, out)
}

func (s *server) signedRead(w http.ResponseWriter, r *http.Request) {
	if !s.tokenFits(r, "read") {
		storageError(w, 400, "invalid signature")
		return
	}
	s.serve(w, r)
}

func (s *server) serve(w http.ResponseWriter, r *http.Request) {
	object := r.PathValue("object")
	if !safePath.MatchString(object) {
		storageError(w, 400, "invalid path")
		return
	}
	path := filepath.Join(s.files, filepath.FromSlash(object))
	file, err := os.Open(path)
	if err != nil {
		storageError(w, 404, "Object not found")
		return
	}
	defer file.Close()
	kind, _ := os.ReadFile(path + ".type")
	if base, _, err := mime.ParseMediaType(string(kind)); err == nil {
		w.Header().Set("Content-Type", base)
	}
	w.Header().Set("Cache-Control", "max-age=3600")
	http.ServeContent(w, r, "", time.Time{}, file)
}

func (s *server) copyObject(w http.ResponseWriter, r *http.Request) {
	var in struct{ BucketID, SourceKey, DestinationKey string }
	if !readJSON(w, r, &in) {
		return
	}
	from, to := in.BucketID+"/"+in.SourceKey, in.BucketID+"/"+in.DestinationKey
	if !safePath.MatchString(from) || !safePath.MatchString(to) {
		storageError(w, 400, "invalid path")
		return
	}
	source := filepath.Join(s.files, filepath.FromSlash(from))
	data, err := os.ReadFile(source)
	if err != nil {
		storageError(w, 404, "Object not found")
		return
	}
	kind, _ := os.ReadFile(source + ".type")
	if err := s.save(to, string(kind), data); err != nil {
		storageError(w, 500, "could not copy")
		return
	}
	writeJSON(w, 200, map[string]any{"Key": to})
}

func (s *server) deleteObject(w http.ResponseWriter, r *http.Request) {
	object := r.PathValue("object")
	if !safePath.MatchString(object) {
		storageError(w, 400, "invalid path")
		return
	}
	path := filepath.Join(s.files, filepath.FromSlash(object))
	if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
		storageError(w, 500, "could not delete")
		return
	}
	_ = os.Remove(path + ".type")
	writeJSON(w, 200, map[string]any{"message": "Successfully deleted"})
}

func (s *server) objectToken(object, use string, life time.Duration) (string, error) {
	return jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{"url": object, "use": use, "exp": s.now().Add(life).Unix()}).SignedString(s.secret)
}

// tokenFits checks the token was made for exactly this file and this use.
func (s *server) tokenFits(r *http.Request, use string) bool {
	claims := jwt.MapClaims{}
	_, err := jwt.ParseWithClaims(r.URL.Query().Get("token"), claims, func(*jwt.Token) (any, error) { return s.secret, nil }, jwt.WithValidMethods([]string{"HS256"}), jwt.WithExpirationRequired())
	object, _ := claims["url"].(string)
	kind, _ := claims["use"].(string)
	return err == nil && kind == use && hmac.Equal([]byte(object), []byte(r.PathValue("object")))
}

func storageError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]any{"statusCode": status, "error": message, "message": message})
}
