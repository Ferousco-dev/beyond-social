package database

import (
	"context"
	"io/fs"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/migrations"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

func TestRetiringProMovesEveryoneToStudioAndGrantsCreditsOnlyToLiveMembers(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	retire, err := fs.ReadFile(migrations.FS, "069_retire_pro.sql")
	if err != nil {
		t.Fatal(err)
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck // the test leaves nothing behind

	member := func(status, plan string, balance int) string {
		id := uuid.NewString()
		if _, err := tx.Exec(ctx, `insert into public.profiles (id, email, display_name) values ($1, $2, 'U')`, id, id[:8]+"@example.com"); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `insert into public.subscriptions (user_id, status, plan, current_period_end) values ($1, $2, nullif($3, ''), now() + interval '20 days')`, id, status, plan); err != nil {
			t.Fatal(err)
		}
		if balance > 0 {
			if _, err := tx.Exec(ctx, `insert into public.credit_balances (user_id, balance) values ($1, $2)`, id, balance); err != nil {
				t.Fatal(err)
			}
			if _, err := tx.Exec(ctx, `insert into public.credit_ledger (user_id, kind, amount, balance_after, idempotency_key) values ($1, 'grant', $2, $2, $3)`, id, balance, "seed:"+id); err != nil {
				t.Fatal(err)
			}
		}
		return id
	}
	live := member("active", "", 10)
	liveEmpty := member("trialing", "", 0)
	ended := member("canceled", "", 5)
	starter := member("active", "starter", 7)

	if _, err := tx.Exec(ctx, string(retire)); err != nil {
		t.Fatal(err)
	}

	var studio int
	if err := tx.QueryRow(ctx, `select credits_per_month from public.plans where id = 'studio'`).Scan(&studio); err != nil {
		t.Fatal(err)
	}
	check := func(id, wantPlan string, wantBalance int) {
		t.Helper()
		var plan string
		var balance, ledger int
		err := tx.QueryRow(ctx, `
			select s.plan, coalesce(b.balance, 0), coalesce((select sum(amount) from public.credit_ledger where user_id = s.user_id), 0)
			from public.subscriptions s left join public.credit_balances b on b.user_id = s.user_id
			where s.user_id = $1`, id).Scan(&plan, &balance, &ledger)
		if err != nil {
			t.Fatal(err)
		}
		if plan != wantPlan || balance != wantBalance || ledger != balance {
			t.Errorf("plan %q balance %d ledger %d, want plan %q balance %d", plan, balance, ledger, wantPlan, wantBalance)
		}
	}
	check(live, "studio", 10+studio)
	check(liveEmpty, "studio", studio)
	check(ended, "studio", 5)
	check(starter, "starter", 7)

	var left int
	if err := tx.QueryRow(ctx, `select count(*) from public.subscriptions where plan is null`).Scan(&left); err != nil {
		t.Fatal(err)
	}
	if left != 0 {
		t.Errorf("%d accounts are still on Pro", left)
	}
	if err := tx.QueryRow(ctx, `select count(*) from public.credit_settings where key like 'pro_%' or key = 'overage_default_cap'`).Scan(&left); err != nil && err != pgx.ErrNoRows {
		t.Fatal(err)
	}
	if left != 0 {
		t.Errorf("%d Pro settings are left", left)
	}
}
