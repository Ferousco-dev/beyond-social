package database

import (
	"context"
	"errors"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/voicelink"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// VoiceLinkStore implements voicelink.Repository.
type VoiceLinkStore struct{ pool *pgxpool.Pool }

func NewVoiceLinkStore(pool *pgxpool.Pool) *VoiceLinkStore { return &VoiceLinkStore{pool: pool} }

const voiceLinkColumns = `id::text, user_id::text, label, expires_at, used_at, coalesce(asset_id::text, '')`

func scanVoiceLink(row pgx.Row) (voicelink.Link, error) {
	var l voicelink.Link
	err := row.Scan(&l.ID, &l.UserID, &l.Label, &l.ExpiresAt, &l.UsedAt, &l.AssetID)
	return l, err
}

func (s *VoiceLinkStore) Create(ctx context.Context, userID string, hash []byte, label string, expires time.Time) (voicelink.Link, error) {
	return scanVoiceLink(s.pool.QueryRow(ctx, `
		insert into public.voice_links (user_id, secret_hash, label, expires_at) values ($1, $2, $3, $4)
		returning `+voiceLinkColumns, userID, hash, label, expires))
}

func (s *VoiceLinkStore) CountOpen(ctx context.Context, userID string, now time.Time) (int, error) {
	var n int
	err := s.pool.QueryRow(ctx, `select count(*) from public.voice_links where user_id = $1 and used_at is null and expires_at > $2`, userID, now).Scan(&n)
	return n, err
}

func (s *VoiceLinkStore) Get(ctx context.Context, userID, id string) (voicelink.Link, error) {
	l, err := scanVoiceLink(s.pool.QueryRow(ctx, `select `+voiceLinkColumns+` from public.voice_links where id = $1 and user_id = $2`, id, userID))
	if errors.Is(err, pgx.ErrNoRows) {
		return voicelink.Link{}, voicelink.ErrNotFound
	}
	return l, err
}

func (s *VoiceLinkStore) FindOpen(ctx context.Context, hash []byte, now time.Time) (voicelink.Link, error) {
	l, err := scanVoiceLink(s.pool.QueryRow(ctx, `
		select `+voiceLinkColumns+` from public.voice_links where secret_hash = $1 and used_at is null and expires_at > $2`, hash, now))
	if errors.Is(err, pgx.ErrNoRows) {
		return voicelink.Link{}, voicelink.ErrGone
	}
	return l, err
}

// Claim spends a link in one guarded update: of many racing finishes, exactly one gets a row back.
func (s *VoiceLinkStore) Claim(ctx context.Context, hash []byte, now time.Time) (voicelink.Link, error) {
	l, err := scanVoiceLink(s.pool.QueryRow(ctx, `
		update public.voice_links set used_at = $2
		where secret_hash = $1 and used_at is null and expires_at > $2
		returning `+voiceLinkColumns, hash, now))
	if errors.Is(err, pgx.ErrNoRows) {
		return voicelink.Link{}, voicelink.ErrGone
	}
	return l, err
}

func (s *VoiceLinkStore) Attach(ctx context.Context, id, assetID string) error {
	_, err := s.pool.Exec(ctx, `update public.voice_links set asset_id = $2 where id = $1 and used_at is not null`, id, assetID)
	return err
}
