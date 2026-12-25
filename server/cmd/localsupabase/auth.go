package main

import (
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"log/slog"
	"math/big"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	errMissing     = errors.New("-files, SUPABASE_JWT_SECRET and SUPABASE_SERVICE_ROLE_KEY are required")
	errNotLoopback = errors.New("-addr must be on this machine, such as 127.0.0.1:54321")
	errBadDatabase = errors.New("DATABASE_URL must be a database on this machine whose name ends in _test")
)

const (
	tokenLife = time.Hour
	codeLife  = 10 * time.Minute
)

// authSchema holds the parts of Supabase the product's own migrations and
// session check rely on.
const authSchema = `
create schema if not exists auth;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $$;
create table if not exists auth.users (
  id uuid primary key,
  email text not null unique,
  salt text not null,
  password text not null,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists auth.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  refresh_hash text not null,
  amr jsonb not null,
  not_after timestamptz
);
create table if not exists auth.codes (
  id bigint generated always as identity primary key,
  email text not null,
  code text not null,
  sent_at timestamptz not null default now(),
  used_at timestamptz
);
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$f$;`

type server struct {
	pool       *pgxpool.Pool
	secret     []byte
	serviceKey string
	files      string
	issuer     string
	now        func() time.Time
}

type method struct {
	Method    string `json:"method"`
	Timestamp int64  `json:"timestamp"`
}

type user struct {
	ID      string
	Email   string
	Meta    json.RawMessage
	Created time.Time
}

func (s *server) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, 200, map[string]any{"ok": true}) })
	mux.HandleFunc("GET /auth/v1/health", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, 200, map[string]any{"ok": true}) })
	mux.HandleFunc("GET /auth/v1/settings", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, 200, map[string]any{"ok": true}) })
	mux.HandleFunc("GET /mail", s.mail)
	mux.HandleFunc("POST /auth/v1/signup", s.signup)
	mux.HandleFunc("POST /auth/v1/token", s.token)
	mux.HandleFunc("POST /auth/v1/otp", s.sendCode)
	mux.HandleFunc("POST /auth/v1/resend", s.sendCode)
	mux.HandleFunc("POST /auth/v1/verify", s.verify)
	mux.HandleFunc("GET /auth/v1/user", s.getUser)
	mux.HandleFunc("PUT /auth/v1/user", s.updateUser)
	mux.HandleFunc("POST /auth/v1/logout", s.logout)
	mux.HandleFunc("DELETE /auth/v1/admin/users/{id}", s.adminOnly(s.removeUser))
	s.storageRoutes(mux)
	return cors(mux)
}

func (s *server) signup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string          `json:"email"`
		Password string          `json:"password"`
		Data     json.RawMessage `json:"data"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	email := normal(in.Email)
	if email == "" || len(in.Password) < 8 {
		authError(w, 422, "weak_password", "Password should be at least 8 characters.")
		return
	}
	if len(in.Data) == 0 {
		in.Data = json.RawMessage(`{}`)
	}
	salt := rand.Text()
	hash, err := hashPassword(in.Password, salt)
	if err != nil {
		serverError(w, err)
		return
	}
	u := user{ID: uuid.NewString(), Email: email, Meta: in.Data, Created: s.now()}
	tag, err := s.pool.Exec(r.Context(), `insert into auth.users (id, email, salt, password, meta) values ($1, $2, $3, $4, $5) on conflict (email) do nothing`, u.ID, u.Email, salt, hash, string(u.Meta))
	if err != nil {
		serverError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		authError(w, 422, "user_already_exists", "User already registered")
		return
	}
	s.startSession(w, r, u, "password")
}

func (s *server) token(w http.ResponseWriter, r *http.Request) {
	if r.URL.Query().Get("grant_type") == "refresh_token" {
		s.refresh(w, r)
		return
	}
	var in struct{ Email, Password string }
	if !readJSON(w, r, &in) {
		return
	}
	var u user
	var salt, stored string
	err := s.pool.QueryRow(r.Context(), `select id::text, email, meta, created_at, salt, password from auth.users where email = $1`, normal(in.Email)).Scan(&u.ID, &u.Email, &u.Meta, &u.Created, &salt, &stored)
	hash, hashErr := hashPassword(in.Password, salt)
	if err != nil || hashErr != nil || !hmac.Equal([]byte(hash), []byte(stored)) {
		authError(w, 400, "invalid_credentials", "Invalid login credentials")
		return
	}
	s.startSession(w, r, u, "password")
}

func (s *server) refresh(w http.ResponseWriter, r *http.Request) {
	var in struct {
		RefreshToken string `json:"refresh_token"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	next := rand.Text()
	var session string
	var amr []method
	var u user
	err := s.pool.QueryRow(r.Context(), `
		update auth.sessions s set refresh_hash = $2 from auth.users u
		where s.refresh_hash = $1 and u.id = s.user_id
		returning s.id::text, s.amr, u.id::text, u.email, u.meta, u.created_at`, digest(in.RefreshToken), digest(next)).
		Scan(&session, &amr, &u.ID, &u.Email, &u.Meta, &u.Created)
	if err != nil {
		authError(w, 400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found")
		return
	}
	s.writeSession(w, u, session, next, amr)
}

func (s *server) sendCode(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"email"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		serverError(w, err)
		return
	}
	code := fmt.Sprintf("%06d", n)
	tag, err := s.pool.Exec(r.Context(), `insert into auth.codes (email, code) select email, $2 from auth.users where email = $1`, normal(in.Email), code)
	if err != nil {
		serverError(w, err)
		return
	}
	if tag.RowsAffected() == 1 {
		slog.Info("sign-in code ready", "see", "/mail")
	}
	writeJSON(w, 200, map[string]any{})
}

func (s *server) verify(w http.ResponseWriter, r *http.Request) {
	var in struct{ Email, Token string }
	if !readJSON(w, r, &in) {
		return
	}
	var u user
	err := s.pool.QueryRow(r.Context(), `
		with newest as (
			select id, email, code, sent_at, used_at from auth.codes where email = $1 order by id desc limit 1
		), used as (
			update auth.codes c set used_at = now() from newest n
			where c.id = n.id and c.code = $2 and c.used_at is null and c.sent_at > now() - make_interval(secs => $3)
			returning c.email
		)
		select u.id::text, u.email, u.meta, u.created_at from auth.users u join used on used.email = u.email`,
		normal(in.Email), in.Token, codeLife.Seconds()).Scan(&u.ID, &u.Email, &u.Meta, &u.Created)
	if errors.Is(err, pgx.ErrNoRows) {
		authError(w, 403, "otp_expired", "Token has expired or is invalid")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	s.startSession(w, r, u, "otp")
}

func (s *server) getUser(w http.ResponseWriter, r *http.Request) {
	if u, _, ok := s.signedIn(w, r); ok {
		writeJSON(w, 200, userJSON(u))
	}
}

func (s *server) updateUser(w http.ResponseWriter, r *http.Request) {
	u, _, ok := s.signedIn(w, r)
	if !ok {
		return
	}
	var in struct {
		Password string          `json:"password"`
		Data     json.RawMessage `json:"data"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	if in.Password != "" {
		salt := rand.Text()
		hash, err := hashPassword(in.Password, salt)
		if err == nil {
			_, err = s.pool.Exec(r.Context(), `update auth.users set salt = $2, password = $3 where id = $1`, u.ID, salt, hash)
		}
		if err != nil {
			serverError(w, err)
			return
		}
	}
	if len(in.Data) > 0 {
		if err := s.pool.QueryRow(r.Context(), `update auth.users set meta = meta || $2::jsonb where id = $1 returning meta`, u.ID, string(in.Data)).Scan(&u.Meta); err != nil {
			serverError(w, err)
			return
		}
	}
	writeJSON(w, 200, userJSON(u))
}

func (s *server) logout(w http.ResponseWriter, r *http.Request) {
	u, session, ok := s.signedIn(w, r)
	if !ok {
		return
	}
	query, args := `delete from auth.sessions where user_id = $1`, []any{u.ID}
	if r.URL.Query().Get("scope") == "local" {
		query, args = `delete from auth.sessions where user_id = $1 and id = $2`, []any{u.ID, session}
	}
	if _, err := s.pool.Exec(r.Context(), query, args...); err != nil {
		serverError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) removeUser(w http.ResponseWriter, r *http.Request) {
	_, err := s.pool.Exec(r.Context(), `with gone as (delete from auth.sessions where user_id = $1) update auth.users set email = id::text || '@deleted.invalid' where id = $1`, r.PathValue("id"))
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{})
}

// mail shows the newest codes, in place of an inbox.
func (s *server) mail(w http.ResponseWriter, r *http.Request) {
	rows, err := s.pool.Query(r.Context(), `select email, code, sent_at from auth.codes order by id desc limit 20`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = io.WriteString(w, `<!doctype html><meta name="viewport" content="width=device-width"><title>Local inbox</title><body style="font:16px system-ui;max-width:520px;margin:40px auto;padding:0 16px"><h1 style="font-size:20px">Local inbox</h1>`)
	for rows.Next() {
		var email, code string
		var sent time.Time
		if err := rows.Scan(&email, &code, &sent); err != nil {
			slog.Error("read code", "error", err)
			return
		}
		_, _ = fmt.Fprintf(w, `<p>%s, %s<br><b style="font-size:28px;letter-spacing:4px">%s</b></p>`, html.EscapeString(email), sent.Local().Format("15:04:05"), html.EscapeString(code))
	}
}

func (s *server) startSession(w http.ResponseWriter, r *http.Request, u user, how string) {
	session, refresh := uuid.NewString(), rand.Text()
	amr := []method{{Method: how, Timestamp: s.now().Unix()}}
	if _, err := s.pool.Exec(r.Context(), `insert into auth.sessions (id, user_id, refresh_hash, amr) values ($1, $2, $3, $4)`, session, u.ID, digest(refresh), amr); err != nil {
		serverError(w, err)
		return
	}
	s.writeSession(w, u, session, refresh, amr)
}

func (s *server) writeSession(w http.ResponseWriter, u user, session, refresh string, amr []method) {
	expires := s.now().Add(tokenLife)
	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"iss": s.issuer, "aud": "authenticated", "role": "authenticated", "sub": u.ID, "email": u.Email,
		"session_id": session, "amr": amr, "aal": "aal1", "user_metadata": u.Meta,
		"iat": s.now().Unix(), "exp": expires.Unix(),
	}).SignedString(s.secret)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{
		"access_token": token, "token_type": "bearer", "expires_in": int(tokenLife.Seconds()), "expires_at": expires.Unix(),
		"refresh_token": refresh, "user": userJSON(u),
	})
}

// signedIn reads the caller from their token, as long as the session still exists.
func (s *server) signedIn(w http.ResponseWriter, r *http.Request) (user, string, bool) {
	raw := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	claims := jwt.MapClaims{}
	if _, err := jwt.ParseWithClaims(raw, claims, func(*jwt.Token) (any, error) { return s.secret, nil }, jwt.WithValidMethods([]string{"HS256"}), jwt.WithExpirationRequired()); err != nil {
		authError(w, 401, "bad_jwt", "invalid JWT")
		return user{}, "", false
	}
	session, _ := claims["session_id"].(string)
	var u user
	err := s.pool.QueryRow(r.Context(), `select u.id::text, u.email, u.meta, u.created_at from auth.sessions s join auth.users u on u.id = s.user_id where s.id = $1`, session).Scan(&u.ID, &u.Email, &u.Meta, &u.Created)
	if err != nil {
		authError(w, 403, "session_not_found", "Session from session_id claim in JWT does not exist")
		return user{}, "", false
	}
	return u, session, true
}

func (s *server) adminOnly(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !hmac.Equal([]byte(r.Header.Get("Authorization")), []byte("Bearer "+s.serviceKey)) {
			authError(w, 401, "not_admin", "not allowed")
			return
		}
		next(w, r)
	}
}

func userJSON(u user) map[string]any {
	created := u.Created.UTC().Format(time.RFC3339)
	return map[string]any{
		"id": u.ID, "aud": "authenticated", "role": "authenticated", "email": u.Email, "email_confirmed_at": created,
		"user_metadata": u.Meta, "app_metadata": map[string]any{"provider": "email"}, "identities": []any{}, "created_at": created,
	}
}

func normal(email string) string { return strings.ToLower(strings.TrimSpace(email)) }

func hashPassword(password, salt string) (string, error) {
	key, err := pbkdf2.Key(sha256.New, password, []byte(salt), 100_000, 32)
	return hex.EncodeToString(key), err
}

func digest(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func readJSON(w http.ResponseWriter, r *http.Request, out any) bool {
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(out); err != nil {
		authError(w, 400, "bad_json", "could not read the request")
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func authError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"code": status, "error_code": code, "msg": message, "message": message})
}

func serverError(w http.ResponseWriter, err error) {
	slog.Error("local supabase", "error", err)
	authError(w, 500, "unexpected_failure", "unexpected failure")
}

func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, HEAD, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "*, authorization, apikey, content-type, x-client-info, x-upsert, x-supabase-api-version, cache-control, range")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
