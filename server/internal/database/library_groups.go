package database

import (
	"context"
	"errors"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// The group methods live on the library store, so an asset and its group are
// always read with the same owner check.

const groupColumns = `id::text, name, kind, about, shared_voice, shared_reference, coalesce(reference_url, ''), coalesce(reference_key, ''), coalesce(reference_media_id::text, ''), created_at`

func scanLibraryGroup(row pgx.Row) (assetlib.Group, error) {
	var g assetlib.Group
	var ref assetlib.Reference
	if err := row.Scan(&g.ID, &g.Name, &g.Kind, &g.About, &g.SharedVoice, &g.SharedReference, &ref.URL, &ref.Key, &ref.MediaID, &g.CreatedAt); err != nil {
		return assetlib.Group{}, err
	}
	if ref.URL != "" {
		g.Reference = &ref
	}
	return g, nil
}

func (s *AssetLibraryStore) ListGroups(ctx context.Context, userID string) ([]assetlib.Group, error) {
	rows, err := s.pool.Query(ctx, `
		select `+groupColumns+` from public.library_groups
		where user_id = $1 order by lower(name), id`, userID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	list := make([]assetlib.Group, 0)
	for rows.Next() {
		g, err := scanLibraryGroup(rows)
		if err != nil {
			return nil, err
		}
		list = append(list, g)
	}
	return list, rows.Err()
}

func (s *AssetLibraryStore) CreateGroup(ctx context.Context, userID, name string) (assetlib.Group, error) {
	g, err := scanLibraryGroup(s.pool.QueryRow(ctx, `
		insert into public.library_groups (user_id, name) values ($1, $2)
		returning `+groupColumns, userID, name))
	return g, groupErr(err)
}

func (s *AssetLibraryStore) RenameGroup(ctx context.Context, userID, id, name string) (assetlib.Group, error) {
	g, err := scanLibraryGroup(s.pool.QueryRow(ctx, `
		update public.library_groups set name = $3, updated_at = now()
		where id = $1 and user_id = $2
		returning `+groupColumns, id, userID, name))
	return g, groupErr(err)
}

func (s *AssetLibraryStore) NoteGroup(ctx context.Context, userID, id, about string) (assetlib.Group, error) {
	g, err := scanLibraryGroup(s.pool.QueryRow(ctx, `
		update public.library_groups set about = $3, updated_at = now()
		where id = $1 and user_id = $2
		returning `+groupColumns, id, userID, about))
	return g, groupErr(err)
}

func (s *AssetLibraryStore) ShareVoice(ctx context.Context, userID, id string, shared bool) (assetlib.Group, error) {
	g, err := scanLibraryGroup(s.pool.QueryRow(ctx, `
		update public.library_groups set shared_voice = $3, updated_at = now()
		where id = $1 and user_id = $2
		returning `+groupColumns, id, userID, shared))
	return g, groupErr(err)
}

// SaveReference saves on the person group while nothing is shared yet, so the
// first reference is in every asset. The person group is locked so two first
// saves at once cannot both decide to be the shared one.
func (s *AssetLibraryStore) SaveReference(ctx context.Context, userID, id string, ref assetlib.Reference) ([]assetlib.Group, error) {
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		target, shares := id, false
		var person string
		err := tx.QueryRow(ctx, `select id::text, reference_url is null from public.library_groups where user_id = $1 and kind = 'person' for update`, userID).Scan(&person, &shares)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if shares {
			target = person
		}
		tag, err := tx.Exec(ctx, `update public.library_groups set shared_reference = shared_reference or $3, updated_at = now() where id = $1 and user_id = $2`, id, userID, shares)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return assetlib.ErrGroupNotFound
		}
		if ref.MediaID != "" {
			var owned bool
			if err := tx.QueryRow(ctx, `select exists (select 1 from public.media where id = $1 and user_id = $2 and kind = 'video')`, ref.MediaID, userID).Scan(&owned); err != nil {
				return err
			}
			if !owned {
				return assetlib.ErrNotFound
			}
		}
		_, err = tx.Exec(ctx, `
			update public.library_groups set reference_url = $3, reference_key = $4, reference_media_id = nullif($5, '')::uuid, updated_at = now()
			where id = $1 and user_id = $2`, target, userID, ref.URL, ref.Key, ref.MediaID)
		return err
	})
	if err != nil {
		return nil, groupErr(err)
	}
	return s.ListGroups(ctx, userID)
}

func (s *AssetLibraryStore) RemoveReference(ctx context.Context, userID, id string) (assetlib.Group, error) {
	g, err := scanLibraryGroup(s.pool.QueryRow(ctx, `
		update public.library_groups set reference_url = null, reference_key = null, reference_media_id = null, updated_at = now()
		where id = $1 and user_id = $2
		returning `+groupColumns, id, userID))
	return g, groupErr(err)
}

func (s *AssetLibraryStore) ShareReference(ctx context.Context, userID, id string, shared bool) (assetlib.Group, error) {
	g, err := scanLibraryGroup(s.pool.QueryRow(ctx, `
		update public.library_groups set shared_reference = $3, updated_at = now()
		where id = $1 and user_id = $2
		returning `+groupColumns, id, userID, shared))
	return g, groupErr(err)
}

func (s *AssetLibraryStore) DeleteGroup(ctx context.Context, userID, id string) error {
	result, err := s.pool.Exec(ctx, `delete from public.library_groups where id = $1 and user_id = $2`, id, userID)
	if err != nil {
		return groupErr(err)
	}
	if result.RowsAffected() == 0 {
		return assetlib.ErrGroupNotFound
	}
	return nil
}

// Assign files an asset in a group. The group must belong to the same person
// as the asset; anyone else's group reads as not found.
func (s *AssetLibraryStore) Assign(ctx context.Context, userID, assetID, groupID string) (assetlib.Asset, error) {
	if groupID != "" {
		var owned bool
		err := s.pool.QueryRow(ctx, `select exists (select 1 from public.library_groups where id = $1 and user_id = $2)`, groupID, userID).Scan(&owned)
		if err != nil {
			return assetlib.Asset{}, groupErr(err)
		}
		if !owned {
			return assetlib.Asset{}, assetlib.ErrGroupNotFound
		}
		return s.touch(ctx, userID, assetID, `group_id = $3::uuid`, groupID)
	}
	return s.touch(ctx, userID, assetID, `group_id = null`)
}

func groupErr(err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return assetlib.ErrGroupNotFound
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case pgInvalidTextRepresentation:
			return assetlib.ErrGroupNotFound
		case pgUniqueViolation:
			return assetlib.ErrGroupNameTaken
		}
	}
	return err
}
