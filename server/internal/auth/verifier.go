// Package auth verifies Supabase access tokens. A token is trusted only after
// its signature, issuer, audience and expiry have all been checked; the user
// ID is taken from the verified `sub` claim and nowhere else.
package auth

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

const audience = "authenticated"

var ErrInvalidToken = errors.New("invalid token")

type Options struct {
	Issuer  string
	JWKSURL string
	// HS256Secret is optional and only for projects on the legacy shared secret.
	HS256Secret string
	HTTPClient  *http.Client
}

type Verifier struct {
	issuer string
	secret []byte
	keys   *keySet
	parser *jwt.Parser
	// sessions, when set, refuses tokens whose sign-in session has ended.
	sessions *sessionCache
}

type claims struct {
	jwt.RegisteredClaims
	Email string `json:"email"`
	Role  string `json:"role"`
	// SessionID is the sign-in session the token belongs to. Signing out ends it.
	SessionID string `json:"session_id"`
	// Methods is how the person signed in. A code from their inbox is "otp".
	Methods []struct {
		Method string `json:"method"`
	} `json:"amr"`
	// Supabase copies the sign-up metadata (name) into the access token.
	Meta struct {
		FullName     string `json:"full_name"`
		Name         string `json:"name"`
		Phone        string `json:"phone"`
		BusinessName string `json:"business_name"`
		Industry     string `json:"industry"`
	} `json:"user_metadata"`
}

func NewVerifier(opts Options) *Verifier {
	client := opts.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 5 * time.Second}
	}
	return &Verifier{
		issuer: opts.Issuer,
		secret: []byte(opts.HS256Secret),
		keys:   newKeySet(opts.JWKSURL, client),
		parser: jwt.NewParser(
			jwt.WithValidMethods([]string{"ES256", "RS256", "HS256"}),
			jwt.WithIssuer(opts.Issuer),
			jwt.WithAudience(audience),
			jwt.WithExpirationRequired(),
			jwt.WithLeeway(5*time.Second),
		),
	}
}

// Verify returns the identity inside a valid token. Every failure wraps
// ErrInvalidToken; the detail is for logs and must not reach clients.
func (v *Verifier) Verify(ctx context.Context, raw string) (Identity, error) {
	if strings.TrimSpace(raw) == "" {
		return Identity{}, fmt.Errorf("%w: empty", ErrInvalidToken)
	}

	var c claims
	if _, err := v.parser.ParseWithClaims(raw, &c, func(t *jwt.Token) (any, error) {
		return v.keyFor(ctx, t)
	}); err != nil {
		return Identity{}, fmt.Errorf("%w: %w", ErrInvalidToken, err)
	}

	if _, err := uuid.Parse(c.Subject); err != nil {
		return Identity{}, fmt.Errorf("%w: subject is not a user id", ErrInvalidToken)
	}
	// The signature only proves the token was issued. A session that has since
	// signed out is refused too, so a copied token does not outlive the sign-out.
	if alive, err := v.SessionAlive(ctx, c.SessionID); err != nil {
		return Identity{}, fmt.Errorf("%w: session could not be checked: %w", ErrInvalidToken, err)
	} else if !alive {
		return Identity{}, fmt.Errorf("%w: session has ended", ErrInvalidToken)
	}
	name := c.Meta.FullName
	if name == "" {
		name = c.Meta.Name
	}
	return Identity{
		UserID: c.Subject, Email: c.Email, Role: c.Role, Name: name, SessionID: c.SessionID,
		Phone: c.Meta.Phone, BusinessName: c.Meta.BusinessName, Industry: c.Meta.Industry,
		EmailProven: slices.ContainsFunc(c.Methods, func(m struct {
			Method string `json:"method"`
		}) bool {
			return m.Method == "otp"
		}),
	}, nil
}

func (v *Verifier) keyFor(ctx context.Context, t *jwt.Token) (any, error) {
	if t.Method.Alg() == "HS256" {
		if len(v.secret) == 0 {
			return nil, errors.New("HS256 tokens are not accepted")
		}
		return v.secret, nil
	}
	kid, _ := t.Header["kid"].(string)
	if kid == "" {
		return nil, errors.New("token has no key id")
	}
	return v.keys.key(ctx, kid)
}
