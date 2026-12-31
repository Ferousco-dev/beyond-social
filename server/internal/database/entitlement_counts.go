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

// Searches counts searches that were accepted, not ones that failed before running.
// Searches counts the ones the person ran. A shared one we ran for their week
// has an id worked out from its words (version 5), so it is left out.
func (c *EntitlementCounter) Searches(ctx context.Context, userID string, since time.Time) (int, error) {
	var n int
	err := c.pool.QueryRow(ctx, `select count(*) from public.discoveries where user_id = $1 and kind = 'search' and created_at >= $2 and status <> 'failed'
		and substr(id::text, 15, 1) = '4'`, userID, since).Scan(&n)
	return n, err
}
