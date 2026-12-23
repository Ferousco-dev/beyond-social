package database

import (
	"context"
	"errors"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/discovery"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// CreditStore implements credits.Store.
type CreditStore struct {
	pool     *pgxpool.Pool
	settings settingsCache
}

func NewCreditStore(pool *pgxpool.Pool) *CreditStore { return &CreditStore{pool: pool} }

func (s *CreditStore) Apply(ctx context.Context, e credits.Entry) (int, bool, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // rollback after commit is a no-op

	// One statement both makes sure the balance row exists and takes its lock,
	// so concurrent entries for one user queue here and two requests cannot
	// spend the same credits. The no-op update is what makes RETURNING work.
	var balance int
	if err := tx.QueryRow(ctx, `
		insert into public.credit_balances (user_id) values ($1)
		on conflict (user_id) do update set user_id = excluded.user_id
		returning balance`, e.UserID).Scan(&balance); err != nil {
		return 0, false, err
	}
	if balance+e.Amount < 0 {
		// A repeat of an entry that already took effect is not a shortfall.
		var done bool
		if err := tx.QueryRow(ctx, `select exists (select 1 from public.credit_ledger where idempotency_key = $1)`, e.Key).Scan(&done); err != nil {
			return 0, false, err
		}
		if done {
			return balance, false, nil
		}
		return balance, false, credits.ErrInsufficient
	}
	// The unique key is the duplicate check: it needs no query of its own, and
	// two requests racing on one key cannot both insert.
	tag, err := tx.Exec(ctx, `
		insert into public.credit_ledger (user_id, kind, amount, balance_after, job_id, idempotency_key, reason, actor_id)
		values ($1, $2, $3, $4, nullif($5, '')::uuid, $6, $7, nullif($8, '')::uuid)
		on conflict (idempotency_key) do nothing`,
		e.UserID, string(e.Kind), e.Amount, balance+e.Amount, e.JobID, e.Key, e.Reason, e.Actor)
	if err != nil {
		return 0, false, err
	}
	if tag.RowsAffected() == 0 {
		return balance, false, nil
	}
	balance += e.Amount
	if _, err := tx.Exec(ctx, `update public.credit_balances set balance = $2, updated_at = now() where user_id = $1`, e.UserID, balance); err != nil {
		return 0, false, err
	}
	return balance, true, tx.Commit(ctx)
}

func (s *CreditStore) Balance(ctx context.Context, userID string) (int, error) {
	var balance int
	err := s.pool.QueryRow(ctx, `select balance from public.credit_balances where user_id = $1`, userID).Scan(&balance)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	return balance, err
}

func (s *CreditStore) EntryAmount(ctx context.Context, key string) (int, bool, error) {
	var amount int
	err := s.pool.QueryRow(ctx, `select amount from public.credit_ledger where idempotency_key = $1`, key).Scan(&amount)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, false, nil
	}
	return amount, err == nil, err
}

func (s *CreditStore) Reserved(ctx context.Context, jobID string) (int, error) {
	var amount int
	err := s.pool.QueryRow(ctx, `select -amount from public.credit_ledger where idempotency_key = $1`, "reserve:"+jobID).Scan(&amount)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	return amount, err
}

func (s *CreditStore) Price(ctx context.Context, action string) (credits.Price, bool, error) {
	p := credits.Price{Action: action}
	err := s.pool.QueryRow(ctx, `select credits, enabled from public.action_prices where action = $1`, action).Scan(&p.Credits, &p.Enabled)
	if errors.Is(err, pgx.ErrNoRows) {
		return credits.Price{}, false, nil
	}
	return p, err == nil, err
}

func (s *CreditStore) SpentSince(ctx context.Context, userID string, since time.Time) (int, error) {
	var spent int
	err := s.pool.QueryRow(ctx, `
		select coalesce(-sum(amount), 0)::int from public.credit_ledger
		where user_id = $1 and created_at >= $2 and kind in ('reserve', 'settle', 'refund')`, userID, since).Scan(&spent)
	return spent, err
}

// SignupOwner claims an email's welcome credits for an account, or returns the
// account that already holds them. One statement, so two sign-ups racing on one
// address cannot both win.
func (s *CreditStore) SignupOwner(ctx context.Context, emailKey, userID string) (string, error) {
	var owner string
	err := s.pool.QueryRow(ctx, `
		with claimed as (
			insert into public.signup_grants (email_key, user_id) values ($1, $2)
			on conflict (email_key) do nothing
			returning user_id
		)
		select user_id::text from claimed
		union all
		select user_id::text from public.signup_grants where email_key = $1
		limit 1`, emailKey, userID).Scan(&owner)
	return owner, err
}

func (s *CreditStore) Setting(ctx context.Context, key string) (int, bool, error) {
	values, err := s.settings.get(ctx, s.allSettings)
	if err != nil {
		return 0, false, err
	}
	v, ok := values[key]
	return v, ok, nil
}

// OpenJobs lists finished jobs that hold a reservation nobody closed.
func (s *CreditStore) OpenJobs(ctx context.Context, olderThan time.Duration, limit int) ([]jobs.Job, error) {
	rows, err := s.pool.Query(ctx, `
		select `+jobColumns+` from public.jobs j
		where status in ('completed', 'failed', 'ready')
		  and updated_at < now() - make_interval(secs => $1)
		  and exists (select 1 from public.credit_ledger where idempotency_key = 'reserve:' || j.id::text)
		  and not exists (select 1 from public.credit_ledger where idempotency_key = 'close:' || j.id::text)
		limit $2`, olderThan.Seconds(), limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []jobs.Job{}
	for rows.Next() {
		job, err := scanJob(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, job)
	}
	return out, rows.Err()
}

// OpenSearches lists finished searches that hold a reservation nobody closed:
// failed ones, and completed ones whose owner never read the results within
// discovery.UnseenRefundAfter. A read keeps the charge at once, so every search
// listed here is refunded.
func (s *CreditStore) OpenSearches(ctx context.Context, olderThan time.Duration, limit int) ([]credits.OpenResource, error) {
	rows, err := s.pool.Query(ctx, `
		select d.id::text, d.user_id::text, false from public.discoveries d
		where ((d.status = 'failed' and d.updated_at < now() - make_interval(secs => $1))
		    or (d.status = 'completed' and d.updated_at < now() - make_interval(secs => $3)))
		  and exists (select 1 from public.credit_ledger where idempotency_key = 'reserve:' || d.id::text)
		  and not exists (select 1 from public.credit_ledger where idempotency_key = 'close:' || d.id::text)
		limit $2`, olderThan.Seconds(), limit, discovery.UnseenRefundAfter.Seconds())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []credits.OpenResource{}
	for rows.Next() {
		var d credits.OpenResource
		if err := rows.Scan(&d.ID, &d.UserID, &d.Delivered); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// OpenRequestCharges lists reservations older than olderThan that were never
// closed and belong to no job or search: work charged inside one request that
// the process never finished. Each is refunded.
func (s *CreditStore) OpenRequestCharges(ctx context.Context, olderThan time.Duration, limit int) ([]credits.OpenResource, error) {
	rows, err := s.pool.Query(ctx, `
		select r.id, l.user_id::text, false
		from public.credit_ledger l
		cross join lateral (select substr(l.idempotency_key, 9) as id) r
		where l.kind = 'reserve'
		  and l.idempotency_key like 'reserve:%'
		  and l.created_at < now() - make_interval(secs => $1)
		  and l.created_at > now() - interval '7 days'
		  and not exists (select 1 from public.credit_ledger c where c.idempotency_key = 'close:' || r.id)
		  and not exists (select 1 from public.jobs j where j.id::text = r.id)
		  and not exists (select 1 from public.discoveries d where d.id::text = r.id)
		limit $2`, olderThan.Seconds(), limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []credits.OpenResource{}
	for rows.Next() {
		var c credits.OpenResource
		if err := rows.Scan(&c.ID, &c.UserID, &c.Delivered); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (s *CreditStore) DailyUsage(ctx context.Context, userID, limitKey string, since time.Time) (int, int, bool, error) {
	var spent int
	var limit *int
	err := s.pool.QueryRow(ctx, `
		select coalesce((select -sum(amount) from public.credit_ledger
		                 where user_id = $1 and created_at >= $3 and kind in ('reserve', 'settle', 'refund')), 0)::int,
		       (select value from public.credit_settings where key = $2)`, userID, limitKey, since).Scan(&spent, &limit)
	if err != nil || limit == nil {
		return spent, 0, false, err
	}
	return spent, *limit, true, nil
}

// LedgerMismatches lists members whose balance differs from the sum of their
// ledger rows, including a ledger with no balance row and the reverse.
func (s *CreditStore) LedgerMismatches(ctx context.Context, limit int) ([]credits.Mismatch, error) {
	rows, err := s.pool.Query(ctx, `
		with sums as (
			select user_id, sum(amount)::bigint as total from public.credit_ledger group by user_id
		)
		select coalesce(b.user_id, s.user_id)::text, coalesce(b.balance, 0), coalesce(s.total, 0)::int
		from public.credit_balances b
		full join sums s on s.user_id = b.user_id
		where coalesce(b.balance, 0) <> coalesce(s.total, 0)
		order by 1
		limit $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []credits.Mismatch
	for rows.Next() {
		var m credits.Mismatch
		if err := rows.Scan(&m.UserID, &m.Balance, &m.LedgerSum); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}
