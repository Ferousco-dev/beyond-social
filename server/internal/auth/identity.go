package auth

import "context"

// Identity is the caller as proven by a verified Supabase access token.
type Identity struct {
	UserID       string `json:"user_id"`
	Email        string `json:"email,omitempty"`
	Role         string `json:"role,omitempty"`
	Name         string `json:"name,omitempty"`
	Phone        string `json:"phone,omitempty"`
	BusinessName string `json:"business_name,omitempty"`
	Industry     string `json:"industry,omitempty"`
	// EmailProven is true when this sign-in used a code sent to the email address.
	EmailProven bool `json:"-"`
	// SessionID is the sign-in session the token came from; never sent back to the client.
	SessionID string `json:"-"`
}

type contextKey struct{}

func WithIdentity(ctx context.Context, id Identity) context.Context {
	return context.WithValue(ctx, contextKey{}, id)
}

func IdentityFromContext(ctx context.Context) (Identity, bool) {
	id, ok := ctx.Value(contextKey{}).(Identity)
	return id, ok
}
