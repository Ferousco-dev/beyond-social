// Package storage talks to Supabase Storage with the service role, to hand a
// private recording to HeyGen through a short-lived signed URL and to delete it
// afterwards.
package storage

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
)

const providerName = "supabase-storage"

var (
	ErrBadPath  = errors.New("invalid storage path")
	ErrNotFound = errors.New("object not found")

	pathPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]*(/[A-Za-z0-9][A-Za-z0-9._-]*)*$`)
)

type Client struct {
	base       string // e.g. https://x.supabase.co/storage/v1
	serviceKey string
	http       *http.Client
}

func NewClient(supabaseURL, serviceRoleKey string) *Client {
	return &Client{
		base:       strings.TrimRight(supabaseURL, "/") + "/storage/v1",
		serviceKey: serviceRoleKey,
		http:       &http.Client{Timeout: 20 * time.Second},
	}
}

// Info is what is known about a stored object without downloading it.
type Info struct {
	Size        int64 // -1 when the server did not say
	ContentType string
}

func objectPath(bucket, path string) (string, error) {
	if !pathPattern.MatchString(path) || strings.Contains(path, "..") || !pathPattern.MatchString(bucket) {
		return "", ErrBadPath
	}
	segments := strings.Split(path, "/")
	for i, s := range segments {
		segments[i] = url.PathEscape(s)
	}
	return url.PathEscape(bucket) + "/" + strings.Join(segments, "/"), nil
}

// SignedURL returns a URL that lets the holder download the object until ttl passes.
func (c *Client) SignedURL(ctx context.Context, bucket, path string, ttl time.Duration) (string, error) {
	p, err := objectPath(bucket, path)
	if err != nil {
		return "", err
	}
	body, _ := json.Marshal(map[string]int{"expiresIn": int(ttl.Seconds())})
	var out struct {
		SignedURL string `json:"signedURL"`
	}
	if err := c.do(ctx, http.MethodPost, "/object/sign/"+p, body, &out); err != nil {
		return "", err
	}
	return c.onOurHost(out.SignedURL)
}

// onOurHost turns a signed path into a full address, and only ever one on the
// same host the request went to.
func (c *Client) onOurHost(signedPath string) (string, error) {
	signed := c.base + "/" + strings.TrimPrefix(signedPath, "/")
	want, _ := url.Parse(c.base)
	got, err := url.Parse(signed)
	if err != nil || got.Host != want.Host {
		return "", &provider.Error{Provider: providerName, Message: "signed url on unexpected host"}
	}
	return signed, nil
}

// SignedURLs signs many objects of one bucket in a single request, by path. An
// object the service cannot sign, such as one that is gone, is left out.
func (c *Client) SignedURLs(ctx context.Context, bucket string, paths []string, ttl time.Duration) (map[string]string, error) {
	for _, path := range paths {
		if _, err := objectPath(bucket, path); err != nil {
			return nil, err
		}
	}
	body, _ := json.Marshal(map[string]any{"expiresIn": int(ttl.Seconds()), "paths": paths})
	var out []struct {
		Path      string `json:"path"`
		SignedURL string `json:"signedURL"`
	}
	if err := c.do(ctx, http.MethodPost, "/object/sign/"+url.PathEscape(bucket), body, &out); err != nil {
		return nil, err
	}
	links := make(map[string]string, len(out))
	for _, one := range out {
		if one.SignedURL == "" {
			continue
		}
		link, err := c.onOurHost(one.SignedURL)
		if err != nil {
			return nil, err
		}
		links[one.Path] = link
	}
	return links, nil
}

// Stat reports the size and type of an object, or ErrNotFound. It asks for the
// object's own headers (HEAD on the authenticated object route), so the type is
// the one the file is stored and served under. The "info" routes answer GET only,
// with a JSON description, and would report a type that is not the file's.
func (c *Client) Stat(ctx context.Context, bucket, path string) (Info, error) {
	p, err := objectPath(bucket, path)
	if err != nil {
		return Info{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodHead, c.base+"/object/authenticated/"+p, nil)
	if err != nil {
		return Info{}, err
	}
	c.auth(req)
	resp, err := c.http.Do(req)
	if err != nil {
		return Info{}, &provider.Error{Provider: providerName, Message: "request failed", Transient: true}
	}
	defer resp.Body.Close()
	switch {
	case resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusBadRequest:
		return Info{}, ErrNotFound
	case resp.StatusCode != http.StatusOK:
		return Info{}, provider.FromHTTPStatus(providerName, resp.StatusCode, "stat failed")
	}
	info := Info{Size: -1, ContentType: strings.ToLower(strings.TrimSpace(strings.SplitN(resp.Header.Get("Content-Type"), ";", 2)[0]))}
	if n, err := strconv.ParseInt(resp.Header.Get("Content-Length"), 10, 64); err == nil {
		info.Size = n
	}
	return info, nil
}

// Upload stores an object from the server, replacing one at the same path. Files
// that arrive from a provider (a finished video) are kept this way so a link
// that expires does not matter later.
func (c *Client) Upload(ctx context.Context, bucket, path, contentType string, data []byte) error {
	p, err := objectPath(bucket, path)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/object/"+p, bytes.NewReader(data))
	if err != nil {
		return err
	}
	c.auth(req)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("x-upsert", "true")
	// A video takes longer than the short timeout used for small requests.
	resp, err := (&http.Client{Timeout: 3 * time.Minute}).Do(req)
	if err != nil {
		return &provider.Error{Provider: providerName, Message: "upload failed", Transient: true}
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return provider.FromHTTPStatus(providerName, resp.StatusCode, "upload failed")
	}
	return nil
}

// Copy duplicates an object inside the storage service. The bytes never leave
// Supabase, so the API server sends and receives almost nothing. A copy that
// already exists at the destination counts as done, so a retry is safe.
func (c *Client) Copy(ctx context.Context, bucket, from, to string) error {
	if _, err := objectPath(bucket, from); err != nil {
		return err
	}
	if _, err := objectPath(bucket, to); err != nil {
		return err
	}
	body, _ := json.Marshal(map[string]string{"bucketId": bucket, "sourceKey": from, "destinationKey": to})
	err := c.do(ctx, http.MethodPost, "/object/copy", body, &struct{}{})
	var pe *provider.Error
	if errors.As(err, &pe) && pe.Status == http.StatusConflict {
		return nil
	}
	return err
}

// OwnObject says which object a link points at when it is a signed link on this
// storage service, and false for any other address.
func (c *Client) OwnObject(link string) (bucket, path string, ok bool) {
	u, err := url.Parse(link)
	base, berr := url.Parse(c.base)
	if err != nil || berr != nil || u.Host != base.Host || u.Scheme != base.Scheme {
		return "", "", false
	}
	rest, found := strings.CutPrefix(u.Path, base.Path+"/object/sign/")
	if !found {
		return "", "", false
	}
	bucket, path, found = strings.Cut(rest, "/")
	if !found || bucket == "" || path == "" {
		return "", "", false
	}
	if _, err := objectPath(bucket, path); err != nil {
		return "", "", false
	}
	return bucket, path, true
}

// Delete removes an object. One that is already gone is not an error.
func (c *Client) Delete(ctx context.Context, bucket, path string) error {
	p, err := objectPath(bucket, path)
	if err != nil {
		return err
	}
	err = c.do(ctx, http.MethodDelete, "/object/"+p, nil, &struct{}{})
	var pe *provider.Error
	if errors.As(err, &pe) && pe.Status == http.StatusNotFound {
		return nil
	}
	return err
}

func (c *Client) auth(req *http.Request) {
	req.Header.Set("Authorization", "Bearer "+c.serviceKey)
	req.Header.Set("apikey", c.serviceKey)
}

func (c *Client) do(ctx context.Context, method, path string, body []byte, out any) error {
	req, err := http.NewRequestWithContext(ctx, method, c.base+path, bytes.NewReader(body))
	if err != nil {
		return err
	}
	c.auth(req)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return &provider.Error{Provider: providerName, Message: "request failed", Transient: true}
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return provider.FromHTTPStatus(providerName, resp.StatusCode, fmt.Sprintf("status %d", resp.StatusCode))
	}
	if err := json.Unmarshal(data, out); err != nil {
		return &provider.Error{Provider: providerName, Status: resp.StatusCode, Message: "malformed response"}
	}
	return nil
}

// SignedUploadToken returns a one-time token that lets a browser upload one
// object to exactly this path, without holding any key of ours. The token is
// the authority, so the path is decided by the caller of this method.
func (c *Client) SignedUploadToken(ctx context.Context, bucket, path string) (string, error) {
	p, err := objectPath(bucket, path)
	if err != nil {
		return "", err
	}
	var out struct {
		URL   string `json:"url"`
		Token string `json:"token"`
	}
	if err := c.do(ctx, http.MethodPost, "/object/upload/sign/"+p, []byte("{}"), &out); err != nil {
		return "", err
	}
	token := out.Token
	if token == "" {
		if u, err := url.Parse(out.URL); err == nil {
			token = u.Query().Get("token")
		}
	}
	if token == "" {
		return "", &provider.Error{Provider: providerName, Message: "no upload token in response"}
	}
	return token, nil
}

// ReadRange returns up to length bytes of an object starting at offset, without
// downloading the rest. A video's length can be read from a few kilobytes of
// its headers this way, instead of holding a whole phone clip in memory.
func (c *Client) ReadRange(ctx context.Context, bucket, path string, offset, length int64) ([]byte, error) {
	p, err := objectPath(bucket, path)
	if err != nil {
		return nil, err
	}
	if offset < 0 || length <= 0 || length > 8<<20 {
		return nil, fmt.Errorf("storage: invalid range %d+%d", offset, length)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/object/authenticated/"+p, nil)
	if err != nil {
		return nil, err
	}
	c.auth(req)
	req.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", offset, offset+length-1))
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, &provider.Error{Provider: providerName, Message: "request failed", Transient: true}
	}
	defer resp.Body.Close()
	switch {
	case resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusBadRequest:
		return nil, ErrNotFound
	case resp.StatusCode == http.StatusRequestedRangeNotSatisfiable:
		return []byte{}, nil
	case resp.StatusCode == http.StatusOK && offset > 0:
		// The server ignored the range and is sending the whole file: refuse
		// rather than read it all.
		return nil, &provider.Error{Provider: providerName, Message: "range not supported"}
	case resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent:
		return nil, provider.FromHTTPStatus(providerName, resp.StatusCode, "read failed")
	}
	return io.ReadAll(io.LimitReader(resp.Body, length))
}
