package credits

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strings"
)

// SignupGrant gives a new account its starting credits, once per email address.
// Deleting an account and signing up again with the same address is a new
// account, so the address itself is remembered and the second account gets
// nothing. It is safe to call again: the account that holds the address is
// granted under a ledger key, so a repeat is a no-op and an interrupted grant
// is finished by the next call.
func (s *Service) SignupGrant(ctx context.Context, userID, email string) error {
	amount, ok, err := s.store.Setting(ctx, SettingSignupGrant)
	if err != nil || !ok || amount == 0 {
		return err
	}
	if key := emailKey(email); key != "" {
		owner, err := s.store.SignupOwner(ctx, key, userID)
		if err != nil {
			return err
		}
		if owner != userID {
			return nil
		}
	}
	_, err = s.Grant(ctx, userID, amount, "signup:"+userID, "welcome credits")
	return err
}

// emailKey is what is stored to remember an address: a SHA-256 of the inbox it
// delivers to, never the address itself. Case, a "+tag" and, for Gmail, dots
// all reach the same inbox, so they give the same key. Empty for no address.
func emailKey(email string) string {
	local, domain, found := strings.Cut(strings.ToLower(strings.TrimSpace(email)), "@")
	if !found || local == "" || domain == "" {
		return ""
	}
	local, _, _ = strings.Cut(local, "+")
	if domain == "googlemail.com" {
		domain = "gmail.com"
	}
	if domain == "gmail.com" {
		local = strings.ReplaceAll(local, ".", "")
	}
	sum := sha256.Sum256([]byte(local + "@" + domain))
	return hex.EncodeToString(sum[:])
}
