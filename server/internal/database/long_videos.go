package database

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/longvideo"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// LongVideoStore keeps long videos. Every read and write by a person is scoped
// to their user_id in SQL; only the worker's Claim and Save see every row.
type LongVideoStore struct{ pool *pgxpool.Pool }

func NewLongVideoStore(pool *pgxpool.Pool) *LongVideoStore { return &LongVideoStore{pool: pool} }

const longVideoColumns = `id::text, user_id::text, project_id::text, state, aspect_ratio, sound, look, voice,
	coalesce(image_media_id::text, ''), notify_email, message, parts, created_at, updated_at, completed_at`

// Create saves a new video on one of the person's own projects. A repeat of
// the same key returns the first video; someone else's project is not found.
func (s *LongVideoStore) Create(ctx context.Context, v longvideo.Video, key string) (longvideo.Video, bool, error) {
	parts, err := json.Marshal(v.Parts)
	if err != nil {
		return longvideo.Video{}, false, fmt.Errorf("%w: parts", longvideo.ErrInvalid)
	}
	created, err := scanLongVideo(s.pool.QueryRow(ctx, `
		insert into public.long_videos (user_id, project_id, idempotency_key, state, aspect_ratio, sound, look, voice,
			image_media_id, notify_email, parts, next_run_at)
		select $1, p.id, nullif($3, ''), $4, $5, $6, $7, $8, nullif($9, '')::uuid, $10, $11, now() + interval '2 minutes'
		from public.editor_projects p
		where p.id = $2 and p.user_id = $1
		on conflict (user_id, idempotency_key) where idempotency_key is not null do nothing
		returning `+longVideoColumns,
		v.UserID, v.ProjectID, key, string(v.State), v.AspectRatio, v.Sound, v.Look, v.Voice, v.ImageMediaID, v.NotifyEmail, parts))
	if err == nil {
		return created, true, nil
	}
	if !errors.Is(err, longvideo.ErrNotFound) || key == "" {
		return longvideo.Video{}, false, err
	}
	existing, err := scanLongVideo(s.pool.QueryRow(ctx, `
		select `+longVideoColumns+` from public.long_videos where user_id = $1 and idempotency_key = $2`, v.UserID, key))
	return existing, false, err
}

func (s *LongVideoStore) Get(ctx context.Context, userID, id string) (longvideo.Video, error) {
	return scanLongVideo(s.pool.QueryRow(ctx, `
		select `+longVideoColumns+` from public.long_videos where id = $1 and user_id = $2`, id, userID))
}

// Claim leases due videos, so two workers never step the same video at once.
func (s *LongVideoStore) Claim(ctx context.Context, n int, lease time.Duration) ([]longvideo.Video, error) {
	rows, err := s.pool.Query(ctx, `
		with due as (
			select id as due_id from public.long_videos
			where state in ('running', 'paused') and next_run_at <= now()
			order by next_run_at
			limit $1
			for update skip locked
		)
		update public.long_videos
		set next_run_at = now() + make_interval(secs => $2)
		from due
		where id = due.due_id
		returning `+longVideoColumns, n, lease.Seconds())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var claimed []longvideo.Video
	for rows.Next() {
		v, err := scanLongVideo(rows)
		if err != nil {
			return nil, err
		}
		claimed = append(claimed, v)
	}
	return claimed, rows.Err()
}

// Save writes a step's result. A finished video is never written again, so a
// late step cannot undo it.
func (s *LongVideoStore) Save(ctx context.Context, v longvideo.Video, next time.Duration) error {
	parts, err := json.Marshal(v.Parts)
	if err != nil {
		return err
	}
	_, err = s.pool.Exec(ctx, `
		update public.long_videos
		set state = $2, message = left($3, 300), parts = $4, updated_at = now(),
			next_run_at = now() + make_interval(secs => $5),
			completed_at = case when $2 in ('completed', 'failed') then now() else null end
		where id = $1 and state in ('running', 'paused')`,
		v.ID, string(v.State), v.Message, parts, next.Seconds())
	return err
}

// Recent lists the person's videos still being made, or finished since a moment, newest first.
func (s *LongVideoStore) Recent(ctx context.Context, userID string, since time.Time, limit int) ([]longvideo.Video, error) {
	rows, err := s.pool.Query(ctx, `
		select `+longVideoColumns+` from public.long_videos
		where user_id = $1 and (state in ('running', 'paused') or completed_at >= $2)
		order by created_at desc
		limit $3`, userID, since, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var videos []longvideo.Video
	for rows.Next() {
		v, err := scanLongVideo(rows)
		if err != nil {
			return nil, err
		}
		videos = append(videos, v)
	}
	return videos, rows.Err()
}

func (s *LongVideoStore) Delete(ctx context.Context, userID, id string) error {
	_, err := s.pool.Exec(ctx, `delete from public.long_videos where id = $1 and user_id = $2`, id, userID)
	return err
}

func scanLongVideo(row pgx.Row) (longvideo.Video, error) {
	var v longvideo.Video
	var state string
	var parts []byte
	var completed *time.Time
	err := row.Scan(&v.ID, &v.UserID, &v.ProjectID, &state, &v.AspectRatio, &v.Sound, &v.Look, &v.Voice,
		&v.ImageMediaID, &v.NotifyEmail, &v.Message, &parts, &v.CreatedAt, &v.UpdatedAt, &completed)
	if completed != nil {
		v.CompletedAt = *completed
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return longvideo.Video{}, longvideo.ErrNotFound
	}
	if err != nil {
		return longvideo.Video{}, err
	}
	v.State = longvideo.State(state)
	if err := json.Unmarshal(parts, &v.Parts); err != nil {
		return longvideo.Video{}, fmt.Errorf("long video %s parts: %w", v.ID, err)
	}
	return v, nil
}
