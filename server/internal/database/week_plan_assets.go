package database

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

// assetLimit keeps the brief short: the places and products touched last.
const assetLimit = 8

// WeekPlanAssets implements weekplan.Assets over the asset library.
type WeekPlanAssets struct{ pool *pgxpool.Pool }

func NewWeekPlanAssets(pool *pgxpool.Pool) *WeekPlanAssets { return &WeekPlanAssets{pool: pool} }

// Saved is each place or product the person saved, with what is in it. People
// and voices are left out: their names are no help to an idea.
func (s *WeekPlanAssets) Saved(ctx context.Context, userID string) ([]string, error) {
	rows, err := s.pool.Query(ctx, `
		select g.name || coalesce(' (' || nullif(g.about, '') || ')', '') || ': ' || string_agg(a.label, ', ' order by a.created_at)
		from public.library_groups g
		join public.library_assets a on a.group_id = g.id and a.user_id = g.user_id
		where g.user_id = $1 and a.kind in ('environment', 'product')
		group by g.id
		order by g.updated_at desc
		limit $2`, userID, assetLimit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	saved := []string{}
	for rows.Next() {
		var line string
		if err := rows.Scan(&line); err != nil {
			return nil, err
		}
		saved = append(saved, line)
	}
	return saved, rows.Err()
}
