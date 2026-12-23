package database

import (
	"context"
	"errors"

	"github.com/Ferousco-dev/beyond-social/server/internal/series"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// SeriesStore persists series and their episodes. Every read and write names
// the user in SQL.
type SeriesStore struct {
	pool *pgxpool.Pool
}

func NewSeriesStore(pool *pgxpool.Pool) *SeriesStore { return &SeriesStore{pool: pool} }

// Create saves a series unless the person already holds as many as allowed.
// The limit only keeps the list short, so two created at the same moment may
// pass it by one.
func (s *SeriesStore) Create(ctx context.Context, userID string, in series.Series) (series.Series, error) {
	out := in
	err := s.pool.QueryRow(ctx, `
		insert into public.series (user_id, name, look, aspect_ratio)
		select $1, $2, $3, $4
		where (select count(*) from public.series where user_id = $1) < $5
		returning id::text, created_at`, userID, in.Name, in.Look, in.AspectRatio, series.MaxSeries).
		Scan(&out.ID, &out.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return series.Series{}, series.ErrFull
	}
	return out, mapError(err)
}

// List returns a person's series, newest first, each with how many episodes
// it has and what the newest was about.
func (s *SeriesStore) List(ctx context.Context, userID string) ([]series.Series, error) {
	rows, err := s.pool.Query(ctx, `
		select s.id::text, s.name, s.look, s.aspect_ratio, s.created_at,
		       (select count(*) from public.series_episodes e where e.series_id = s.id),
		       coalesce((select e.summary from public.series_episodes e where e.series_id = s.id order by e.number desc limit 1), '')
		from public.series s where s.user_id = $1
		order by s.created_at desc, s.id limit $2`, userID, series.MaxSeries)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	list := make([]series.Series, 0)
	for rows.Next() {
		var one series.Series
		if err := rows.Scan(&one.ID, &one.Name, &one.Look, &one.AspectRatio, &one.CreatedAt, &one.Episodes, &one.Latest); err != nil {
			return nil, mapError(err)
		}
		list = append(list, one)
	}
	return list, rows.Err()
}

func (s *SeriesStore) Delete(ctx context.Context, userID, id string) error {
	tag, err := s.pool.Exec(ctx, `delete from public.series where id = $1 and user_id = $2`, id, userID)
	if err != nil {
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return series.ErrNotFound
	}
	return nil
}

// AddEpisode numbers the episode after the series' last one. The series' row
// is locked while it does, so episodes added at the same moment queue up and
// each gets its own number. A key seen before returns its episode.
func (s *SeriesStore) AddEpisode(ctx context.Context, userID, id, key, summary string) (series.Episode, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return series.Episode{}, mapError(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var owned bool
	err = tx.QueryRow(ctx, `select true from public.series where id = $1 and user_id = $2 for update`, id, userID).Scan(&owned)
	if errors.Is(err, pgx.ErrNoRows) {
		return series.Episode{}, series.ErrNotFound
	}
	if err != nil {
		return series.Episode{}, mapError(err)
	}
	var ep series.Episode
	err = tx.QueryRow(ctx, `select number, summary from public.series_episodes where series_id = $1 and key = $2`, id, key).Scan(&ep.Number, &ep.Summary)
	if err == nil {
		return ep, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return series.Episode{}, mapError(err)
	}
	var count, last int
	if err := tx.QueryRow(ctx, `select count(*), coalesce(max(number), 0) from public.series_episodes where series_id = $1`, id).Scan(&count, &last); err != nil {
		return series.Episode{}, mapError(err)
	}
	if count >= series.MaxEpisodes {
		return series.Episode{}, series.ErrFull
	}
	err = tx.QueryRow(ctx, `
		insert into public.series_episodes (series_id, user_id, number, key, summary)
		values ($1, $2, $3, $4, $5) returning number, summary`, id, userID, last+1, key, summary).Scan(&ep.Number, &ep.Summary)
	if err != nil {
		return series.Episode{}, mapError(err)
	}
	if err := tx.Commit(ctx); err != nil {
		return series.Episode{}, mapError(err)
	}
	return ep, nil
}

// Story returns the series' look and its latest episodes, oldest first.
func (s *SeriesStore) Story(ctx context.Context, userID, id string, latest int) (series.Story, error) {
	var story series.Story
	err := s.pool.QueryRow(ctx, `
		select s.name, s.look, coalesce((select max(e.number) from public.series_episodes e where e.series_id = s.id), 0) + 1
		from public.series s where s.id = $1 and s.user_id = $2`, id, userID).Scan(&story.Name, &story.Look, &story.Next)
	if errors.Is(err, pgx.ErrNoRows) {
		return series.Story{}, series.ErrNotFound
	}
	if err != nil {
		return series.Story{}, mapError(err)
	}
	rows, err := s.pool.Query(ctx, `
		select number, summary from (
			select number, summary from public.series_episodes where series_id = $1 and user_id = $2 order by number desc limit $3
		) newest order by number`, id, userID, latest)
	if err != nil {
		return series.Story{}, mapError(err)
	}
	defer rows.Close()
	for rows.Next() {
		var ep series.Episode
		if err := rows.Scan(&ep.Number, &ep.Summary); err != nil {
			return series.Story{}, mapError(err)
		}
		story.Earlier = append(story.Earlier, ep)
	}
	return story, rows.Err()
}
