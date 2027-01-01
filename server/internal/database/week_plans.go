package database

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Ferousco-dev/beyond-social/server/internal/weekplan"
)

// WeekPlanStore implements weekplan.Store.
type WeekPlanStore struct{ pool *pgxpool.Pool }

func NewWeekPlanStore(pool *pgxpool.Pool) *WeekPlanStore { return &WeekPlanStore{pool: pool} }

func (s *WeekPlanStore) Get(ctx context.Context, userID, week string) (weekplan.Plan, bool, error) {
	p := weekplan.Plan{Week: week}
	var raw []byte
	err := s.pool.QueryRow(ctx, `select ideas, created_at from public.week_plans where user_id = $1 and week = $2`, userID, week).Scan(&raw, &p.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return weekplan.Plan{}, false, nil
	}
	if err != nil {
		return weekplan.Plan{}, false, err
	}
	if err := json.Unmarshal(raw, &p.Ideas); err != nil {
		return weekplan.Plan{}, false, err
	}
	return p, true, nil
}

// Save keeps the first plan of a week for an industry, and one for a new
// industry takes its place. A plan written at the same moment by a second
// request is dropped and the first returned, with kept false.
func (s *WeekPlanStore) Save(ctx context.Context, userID string, p weekplan.Plan) (weekplan.Plan, bool, error) {
	raw, err := json.Marshal(p.Ideas)
	if err != nil {
		return weekplan.Plan{}, false, err
	}
	tag, err := s.pool.Exec(ctx, `
		insert into public.week_plans (user_id, week, ideas, created_at) values ($1, $2, $3, $4)
		on conflict (user_id, week) do update set ideas = excluded.ideas, created_at = excluded.created_at
		where coalesce(week_plans.ideas->0->>'industry', '') <> coalesce(excluded.ideas->0->>'industry', '')`, userID, p.Week, raw, p.CreatedAt)
	if err != nil {
		return weekplan.Plan{}, false, err
	}
	saved, _, err := s.Get(ctx, userID, p.Week)
	return saved, tag.RowsAffected() == 1, err
}
