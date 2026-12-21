package database

import (
	"context"
	"errors"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// UsageStore implements credits.UsageStore.
type UsageStore struct{ pool *pgxpool.Pool }

func NewUsageStore(pool *pgxpool.Pool) *UsageStore { return &UsageStore{pool: pool} }

// Plan says which plan is in force. A card plan lasts while Stripe keeps it
// active, with three days of grace while a failed card is retried. A PayNow plan
// lasts until the end of the period paid for. A row with no plan is not a paid plan.
func (s *UsageStore) Plan(ctx context.Context, userID string) (credits.Plan, error) {
	var plan string
	err := s.pool.QueryRow(ctx, `
		select coalesce(plan, 'free') from public.subscriptions
		where user_id = $1
		  and ((status in ('active', 'trialing') and (method = 'card' or current_period_end > now()))
		       or (status = 'past_due' and current_period_end + interval '3 days' > now()))`, userID).Scan(&plan)
	if errors.Is(err, pgx.ErrNoRows) {
		return credits.PlanFree, nil
	}
	if err != nil {
		return credits.PlanFree, err
	}
	return credits.Plan(plan), nil
}

func (s *UsageStore) Record(ctx context.Context, ev credits.UsageEvent) error {
	_, err := s.pool.Exec(ctx, `
		insert into public.usage_events (job_id, user_id, credits, mult_pct, overage) values ($1, $2, $3, $4, $5)
		on conflict (job_id) do nothing`, ev.JobID, ev.UserID, ev.Credits, max(ev.MultPct, 1), ev.Overage)
	return err
}

func (s *UsageStore) Event(ctx context.Context, jobID string) (credits.UsageEvent, bool, error) {
	var ev credits.UsageEvent
	err := s.pool.QueryRow(ctx, `select job_id, user_id::text, points, credits, mult_pct, overage from public.usage_events where job_id = $1`, jobID).
		Scan(&ev.JobID, &ev.UserID, &ev.Points, &ev.Credits, &ev.MultPct, &ev.Overage)
	if errors.Is(err, pgx.ErrNoRows) {
		return ev, false, nil
	}
	return ev, err == nil, err
}

// Release gives back points from a job charged under the retired Pro plan, so
// the job closes without touching credits.
func (s *UsageStore) Release(ctx context.Context, jobID string, points int) error {
	if points <= 0 {
		return nil
	}
	_, err := s.pool.Exec(ctx, `update public.usage_events set points = greatest(points - $2, 0) where job_id = $1`, jobID, points)
	return err
}
