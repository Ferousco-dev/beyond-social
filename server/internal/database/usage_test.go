package database

import (
	"context"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/google/uuid"
)

func newPaidUser(t *testing.T, status string) (*UsageStore, string) {
	t.Helper()
	pool := testPool(t)
	ctx := context.Background()
	user := uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(ctx, user, user[:8]+"@example.com", "U"); err != nil {
		t.Fatal(err)
	}
	if status != "" {
		if _, err := pool.Exec(ctx, `insert into public.subscriptions (user_id, status, plan, current_period_end) values ($1, $2, 'studio', now() + interval '20 days')`, user, status); err != nil {
			t.Fatal(err)
		}
	}
	return NewUsageStore(pool), user
}

func TestPlanFollowsTheSubscription(t *testing.T) {
	ctx := context.Background()
	for status, want := range map[string]credits.Plan{"": credits.PlanFree, "active": credits.Plan("studio"), "trialing": credits.Plan("studio"), "canceled": credits.PlanFree, "incomplete": credits.PlanFree} {
		store, user := newPaidUser(t, status)
		if got, err := store.Plan(ctx, user); err != nil || got != want {
			t.Errorf("status %q: plan %q err %v, want %q", status, got, err, want)
		}
	}
	// A failed renewal keeps the plan for a few days, then stops.
	store, user := newPaidUser(t, "past_due")
	if got, _ := store.Plan(ctx, user); got != credits.Plan("studio") {
		t.Errorf("past due inside the grace period: %q", got)
	}
	if _, err := store.pool.Exec(ctx, `update public.subscriptions set current_period_end = now() - interval '4 days' where user_id = $1`, user); err != nil {
		t.Fatal(err)
	}
	if got, _ := store.Plan(ctx, user); got != credits.PlanFree {
		t.Errorf("past due beyond the grace period: %q", got)
	}
}

func TestAJobFromTheRetiredProPlanReleasesItsPoints(t *testing.T) {
	store, user := newPaidUser(t, "active")
	ctx := context.Background()
	job := uuid.NewString()
	if _, err := store.pool.Exec(ctx, `insert into public.usage_events (job_id, user_id, points, credits, mult_pct) values ($1, $2, 40, 0, 1)`, job, user); err != nil {
		t.Fatal(err)
	}
	if err := store.Release(ctx, job, 15); err != nil {
		t.Fatal(err)
	}
	if ev, found, err := store.Event(ctx, job); err != nil || !found || ev.Points != 25 {
		t.Fatalf("after a partial release: %+v %v %v", ev, found, err)
	}
	if err := store.Release(ctx, job, 100); err != nil {
		t.Fatal(err)
	}
	if ev, _, _ := store.Event(ctx, job); ev.Points != 0 {
		t.Fatalf("released more than was held: %d", ev.Points)
	}
}
