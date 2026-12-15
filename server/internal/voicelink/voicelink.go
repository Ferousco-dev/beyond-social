// Package voicelink lets someone record a voice on their phone for the
// library on their computer. The computer asks for a link and shows it as a QR
// code; the phone proves it holds the link's secret to upload one recording.
// A link belongs to one person, lasts ten minutes and is spent by its first
// finished recording.
package voicelink

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"strings"
	"time"
)

const (
	// Life is how long a link works after it is made.
	Life = 10 * time.Minute
	// MaxOpen is how many unspent, unexpired links one person may hold.
	MaxOpen     = 5
	secretBytes = 32
)

var (
	ErrNotFound = errors.New("voice link not found")
	// ErrGone covers a spent, expired or unknown secret alike, so the phone
	// learns nothing about which links exist.
	ErrGone    = errors.New("voice link expired or already used")
	ErrTooMany = errors.New("too many open voice links")
	ErrInvalid = errors.New("invalid voice link")
)

// Link is one recording link as its owner sees it.
type Link struct {
	ID        string     `json:"id"`
	UserID    string     `json:"-"`
	Label     string     `json:"label"`
	ExpiresAt time.Time  `json:"expires_at"`
	UsedAt    *time.Time `json:"used_at,omitempty"`
	AssetID   string     `json:"asset_id,omitempty"`
}

// State says where a link stands: waiting for the phone, done, or expired.
func (l Link) State(now time.Time) string {
	switch {
	case l.AssetID != "":
		return "done"
	case l.UsedAt != nil:
		return "saving"
	case !now.Before(l.ExpiresAt):
		return "expired"
	default:
		return "waiting"
	}
}

// Repository keeps links. Claim must spend a link in one guarded update, so
// of many finishes racing for the same link exactly one wins.
type Repository interface {
	Create(ctx context.Context, userID string, hash []byte, label string, expires time.Time) (Link, error)
	CountOpen(ctx context.Context, userID string, now time.Time) (int, error)
	Get(ctx context.Context, userID, id string) (Link, error)
	FindOpen(ctx context.Context, hash []byte, now time.Time) (Link, error)
	Claim(ctx context.Context, hash []byte, now time.Time) (Link, error)
	Attach(ctx context.Context, id, assetID string) error
}

type Service struct {
	repo Repository
	now  func() time.Time
}

func NewService(repo Repository) *Service { return &Service{repo: repo, now: time.Now} }

// WithClock is for tests.
func (s *Service) WithClock(now func() time.Time) *Service { s.now = now; return s }

// Hash is what is stored in place of a secret.
func Hash(secret string) []byte {
	sum := sha256.Sum256([]byte(secret))
	return sum[:]
}

// Create makes a link for a voice with this label and returns it with its
// secret. The secret is never stored and is returned only here.
func (s *Service) Create(ctx context.Context, userID, label string) (Link, string, error) {
	label = strings.TrimSpace(label)
	if label == "" || len([]rune(label)) > 60 {
		return Link{}, "", ErrInvalid
	}
	open, err := s.repo.CountOpen(ctx, userID, s.now())
	if err != nil {
		return Link{}, "", err
	}
	if open >= MaxOpen {
		return Link{}, "", ErrTooMany
	}
	raw := make([]byte, secretBytes)
	if _, err := rand.Read(raw); err != nil {
		return Link{}, "", err
	}
	secret := base64.RawURLEncoding.EncodeToString(raw)
	link, err := s.repo.Create(ctx, userID, Hash(secret), label, s.now().Add(Life))
	if err != nil {
		return Link{}, "", err
	}
	return link, secret, nil
}

// Get returns one of the owner's links.
func (s *Service) Get(ctx context.Context, userID, id string) (Link, error) {
	return s.repo.Get(ctx, userID, id)
}

// Open finds the link a phone's secret belongs to, while it still works.
func (s *Service) Open(ctx context.Context, secret string) (Link, error) {
	if !wellFormed(secret) {
		return Link{}, ErrGone
	}
	return s.repo.FindOpen(ctx, Hash(secret), s.now())
}

// Claim spends the link. Only the first caller gets it; everyone after, ErrGone.
func (s *Service) Claim(ctx context.Context, secret string) (Link, error) {
	if !wellFormed(secret) {
		return Link{}, ErrGone
	}
	return s.repo.Claim(ctx, Hash(secret), s.now())
}

// Attach records the voice the link made, so the computer can show it.
func (s *Service) Attach(ctx context.Context, id, assetID string) error {
	return s.repo.Attach(ctx, id, assetID)
}

func wellFormed(secret string) bool {
	raw, err := base64.RawURLEncoding.DecodeString(secret)
	return err == nil && len(raw) == secretBytes
}
