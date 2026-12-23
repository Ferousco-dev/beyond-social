package database

import (
	"context"
	"errors"

	"github.com/Ferousco-dev/beyond-social/server/internal/cast"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// CastStore persists the pictures drawn for each person's looks. Every read
// and write names the user in SQL.
type CastStore struct {
	pool *pgxpool.Pool
}

func NewCastStore(pool *pgxpool.Pool) *CastStore { return &CastStore{pool: pool} }

func (s *CastStore) Find(ctx context.Context, userID, key string) (generate.SavedSheet, bool, error) {
	var sheet generate.SavedSheet
	err := s.pool.QueryRow(ctx, `
		select name, look, aspect_ratio, scene_url, portrait_url,
		       coalesce(scene_media_id::text, ''), coalesce(portrait_media_id::text, ''), drawn_at, links_until
		from public.cast_sheets where user_id = $1 and look_key = $2`, userID, key).
		Scan(&sheet.Name, &sheet.Look, &sheet.AspectRatio, &sheet.Sheet.Scene, &sheet.Sheet.Portrait,
			&sheet.SceneMediaID, &sheet.PortraitMediaID, &sheet.DrawnAt, &sheet.LinksUntil)
	if errors.Is(err, pgx.ErrNoRows) {
		return generate.SavedSheet{}, false, nil
	}
	if err != nil {
		return generate.SavedSheet{}, false, mapError(err)
	}
	return sheet, true, nil
}

// Save keeps a look's newest pictures, replacing the ones before. The name is
// set only the first time, so a person's own name for a cast member stays.
func (s *CastStore) Save(ctx context.Context, userID, key string, sheet generate.SavedSheet) error {
	_, err := s.pool.Exec(ctx, `
		insert into public.cast_sheets
			(user_id, look_key, name, look, aspect_ratio, scene_url, portrait_url, scene_media_id, portrait_media_id, drawn_at, links_until)
		values ($1, $2, $3, $4, $5, $6, $7, nullif($8, '')::uuid, nullif($9, '')::uuid, $10, $11)
		on conflict (user_id, look_key) do update
		set scene_url = excluded.scene_url, portrait_url = excluded.portrait_url,
		    scene_media_id = excluded.scene_media_id, portrait_media_id = excluded.portrait_media_id,
		    drawn_at = excluded.drawn_at, links_until = excluded.links_until`,
		userID, key, sheet.Name, sheet.Look, sheet.AspectRatio, sheet.Sheet.Scene, sheet.Sheet.Portrait,
		sheet.SceneMediaID, sheet.PortraitMediaID, sheet.DrawnAt, sheet.LinksUntil)
	return mapError(err)
}

const castColumns = `id::text, name, look, aspect_ratio, drawn_at, coalesce(scene_media_id::text, ''), coalesce(portrait_media_id::text, '')`

func scanMember(row pgx.Row) (cast.Member, error) {
	var m cast.Member
	err := row.Scan(&m.ID, &m.Name, &m.Look, &m.AspectRatio, &m.DrawnAt, &m.SceneMediaID, &m.PortraitMediaID)
	if errors.Is(err, pgx.ErrNoRows) {
		return cast.Member{}, cast.ErrNotFound
	}
	return m, mapError(err)
}

// List returns a person's cast, newest first.
func (s *CastStore) List(ctx context.Context, userID string) ([]cast.Member, error) {
	rows, err := s.pool.Query(ctx, `select `+castColumns+` from public.cast_sheets
		where user_id = $1 order by drawn_at desc, id limit 50`, userID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	list := make([]cast.Member, 0)
	for rows.Next() {
		m, err := scanMember(rows)
		if err != nil {
			return nil, err
		}
		list = append(list, m)
	}
	return list, rows.Err()
}

func (s *CastStore) Rename(ctx context.Context, userID, id, name string) (cast.Member, error) {
	return scanMember(s.pool.QueryRow(ctx, `update public.cast_sheets set name = $3
		where id = $1 and user_id = $2 returning `+castColumns, id, userID, name))
}

func (s *CastStore) Delete(ctx context.Context, userID, id string) error {
	tag, err := s.pool.Exec(ctx, `delete from public.cast_sheets where id = $1 and user_id = $2`, id, userID)
	if err != nil {
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return cast.ErrNotFound
	}
	return nil
}
