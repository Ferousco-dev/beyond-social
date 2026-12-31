package database

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// EntitlementCounter counts what a user has already used, for Free plan limits.
type EntitlementCounter struct{ pool *pgxpool.Pool }

func NewEntitlementCounter(pool *pgxpool.Pool) *EntitlementCounter {
	return &EntitlementCounter{pool: pool}
}

// freeEmpty is how many searches that found nothing a person may have before
// they count. Each one still costs us, so they are not without end.
const freeEmpty = 3

// Searches counts the searches the person ran, not ones that failed before running. A shared one we ran for their week
// has an id worked out from its words (version 5), so it is left out.
func (c *EntitlementCounter) Searches(ctx context.Context, userID string, since time.Time) (int, error) {
	var n int
	err := c.pool.QueryRow(ctx, `
		select count(*) filter (where not empty) + greatest(count(*) filter (where empty) - $3, 0)
		from (select status = 'completed' and result_count = 0 as empty from public.discoveries where user_id = $1 and kind = 'search' and created_at >= $2 and status <> 'failed'
		and substr(id::text, 15, 1) = '4') mine`, userID, since, freeEmpty).Scan(&n)
	return n, err
}
