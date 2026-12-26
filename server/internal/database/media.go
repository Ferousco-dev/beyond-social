package database

import (
	"context"
	"errors"

	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// MediaStore implements media.Store. Reads filter on user_id in SQL, so a file
// that belongs to someone else is indistinguishable from one that does not exist.
type MediaStore struct {
	pool *pgxpool.Pool
}

func NewMediaStore(pool *pgxpool.Pool) *MediaStore { return &MediaStore{pool: pool} }

const mediaColumns = `id::text, user_id::text, kind, name, mime_type, size_bytes, path, ready_at is not null, created_at, coalesce(source_job_id::text, '')`

func scanMedia(row pgx.Row) (media.Item, error) {
	var i media.Item
	var kind string
	err := row.Scan(&i.ID, &i.UserID, &kind, &i.Name, &i.MIME, &i.Size, &i.Path, &i.Ready, &i.CreatedAt, &i.SourceJobID)
	i.Kind = media.Kind(kind)
	if errors.Is(err, pgx.ErrNoRows) || isInvalidText(err) {
		return media.Item{}, media.ErrNotFound
	}
	return i, err
}

func (s *MediaStore) Create(ctx context.Context, i media.Item) (media.Item, error) {
	return scanMedia(s.pool.QueryRow(ctx, `
		insert into public.media (id, user_id, kind, name, mime_type, size_bytes, path, source_job_id)
		values ($1, $2, $3, $4, $5, $6, $7, nullif($8, '')::uuid)
		returning `+mediaColumns, i.ID, i.UserID, string(i.Kind), i.Name, i.MIME, i.Size, i.Path, i.SourceJobID))
}

// Delete forgets one of the user's own files. Somebody else's is left alone.
func (s *MediaStore) Delete(ctx context.Context, userID, id string) error {
	_, err := s.pool.Exec(ctx, `delete from public.media where id = $1 and user_id = $2`, id, userID)
	return err
}

func (s *MediaStore) Get(ctx context.Context, userID, id string) (media.Item, error) {
	return scanMedia(s.pool.QueryRow(ctx, `select `+mediaColumns+` from public.media where id = $1 and user_id = $2`, id, userID))
}

func (s *MediaStore) GetMany(ctx context.Context, userID string, ids []string) ([]media.Item, error) {
	rows, err := s.pool.Query(ctx, `select `+mediaColumns+` from public.media where user_id = $1 and id = any($2::uuid[])`, userID, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]media.Item, 0, len(ids))
	for rows.Next() {
		item, err := scanMedia(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (s *MediaStore) MarkReady(ctx context.Context, id string, size int64) error {
	_, err := s.pool.Exec(ctx, `update public.media set ready_at = coalesce(ready_at, now()), size_bytes = $2 where id = $1`, id, size)
	return err
}

func (s *MediaStore) FindByJob(ctx context.Context, userID, jobID string) (media.Item, bool, error) {
	item, err := scanMedia(s.pool.QueryRow(ctx, `select `+mediaColumns+` from public.media where user_id = $1 and source_job_id = $2 and ready_at is not null`, userID, jobID))
	if errors.Is(err, media.ErrNotFound) {
		return media.Item{}, false, nil
	}
	return item, err == nil, err
}
