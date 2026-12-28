package database

import (
	"context"

	"github.com/Ferousco-dev/beyond-social/server/internal/funds"
	"github.com/jackc/pgx/v5/pgxpool"
)

// FundsStore reads what is already promised to videos being made.
type FundsStore struct{ pool *pgxpool.Pool }

func NewFundsStore(pool *pgxpool.Pool) *FundsStore { return &FundsStore{pool: pool} }

// Started says whether any of the person's keys has a job that did not fail.
func (s *FundsStore) Started(ctx context.Context, userID string, keys []string) (bool, error) {
	if len(keys) == 0 {
		return false, nil
	}
	var found bool
	err := s.pool.QueryRow(ctx, `
		select exists (
			select 1 from public.jobs
			where user_id = $1 and idempotency_key = any($2) and status <> 'failed'
		)`, userID, keys).Scan(&found)
	return found, err
}

// Waiting sums the parts of running videos that have not been started yet.
func (s *FundsStore) Waiting(ctx context.Context, exceptVideoID string) ([]funds.Need, error) {
	rows, err := s.pool.Query(ctx, `
		select v.sound,
			coalesce(sum((p->>'seconds')::int) filter (where not talk), 0)::int,
			coalesce(sum((p->>'seconds')::int) filter (where talk), 0)::int
		from public.long_videos v
		cross join lateral jsonb_array_elements(v.parts) p
		cross join lateral (select coalesce((p->>'talk')::boolean, false) and not coalesce((p->>'spoken')::boolean, false) as talk) kind
		where v.state = 'running' and v.id::text <> $1
			and p->>'state' = 'pending' and coalesce(p->>'media_id', '') = ''
		group by v.sound`, exceptVideoID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var needs []funds.Need
	for rows.Next() {
		var n funds.Need
		if err := rows.Scan(&n.Sound, &n.ClipSeconds, &n.TalkSeconds); err != nil {
			return nil, err
		}
		needs = append(needs, n)
	}
	return needs, rows.Err()
}
