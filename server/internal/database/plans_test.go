package database

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/billing"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type planWorld struct {
	pool  *pgxpool.Pool
	store *BillingStore
	svc   *billing.Service
	user  string
}

func newPlanWorld(t *testing.T) planWorld {
	t.Helper()
	pool := testPool(t)
	ctx := context.Background()
	user := uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(ctx, user, user[:8]+"@example.com", "U"); err != nil {
		t.Fatal(err)
	}
	store := NewBillingStore(pool)
	svc := billing.NewService(store, credits.NewService(NewCreditStore(pool)), nil, "https://app.example").WithPlans(store)
	return planWorld{pool: pool, store: store, svc: svc, user: user}
}

func (w planWorld) balance(t *testing.T) int {
	t.Helper()
	n, err := NewCreditStore(w.pool).Balance(context.Background(), w.user)
	if err != nil {
		t.Fatal(err)
	}
	return n
}

// payNow makes a pending PayNow payment for a plan, as Subscribe does, and returns its Stripe session.
func (w planWorld) payNow(t *testing.T, planID, interval string) (billing.PlanPayment, string) {
	t.Helper()
	ctx := context.Background()
	plan, err := w.store.PlanByID(ctx, planID)
	if err != nil {
		t.Fatal(err)
	}
	p, err := w.store.CreatePlanPayment(ctx, billing.PlanPayment{
		UserID: w.user, Plan: plan.ID, PlanName: plan.Name, Interval: interval, Method: billing.MethodPayNow,
		Credits: plan.CreditsFor(interval), AmountCents: plan.PriceFor(interval), Currency: plan.Currency,
	})
	if err != nil {
		t.Fatal(err)
	}
	session := "cs_" + uuid.NewString()
	if err := w.store.AttachPlanSession(ctx, p.ID, session); err != nil {
		t.Fatal(err)
	}
	return p, session
}

func paidEvent(session string, subtotal int, currency string) []byte {
	return []byte(fmt.Sprintf(`{"type":"checkout.session.completed","data":{"object":{"id":%q,"mode":"payment","payment_status":"paid",
		"payment_intent":"pi_%s","amount_subtotal":%d,"currency":%q,"metadata":{"plan_payment_id":"x"}}}}`, session, session, subtotal, currency))
}

func TestTheMigrationSeedsThePlansInSingaporeDollars(t *testing.T) {
	w := newPlanWorld(t)
	plans, err := w.store.Plans(context.Background(), true)
	if err != nil || len(plans) != 3 {
		t.Fatalf("%+v %v", plans, err)
	}
	want := map[string][3]int{"starter": {2000, 13500, 162000}, "creator": {4700, 20500, 246000}, "studio": {9400, 31900, 382800}}
	for _, p := range plans {
		if got := [3]int{p.CreditsPerMonth, p.MonthCents, p.YearCents}; got != want[p.ID] || p.Currency != "sgd" {
			t.Errorf("%s = %+v", p.ID, p)
		}
	}
	packs, _ := w.store.Packs(context.Background(), true)
	for _, p := range packs {
		if p.Currency != "sgd" || p.Name == "Starter" || p.Name == "Creator" || p.Name == "Studio" {
			t.Errorf("pack still has the old price or a plan's name: %+v", p)
		}
		if p.Name == "Large pack" && (p.Credits != 1600 || p.PriceCents != 24900) {
			t.Errorf("the large pack is 1,600 credits for S$249, got %+v", p)
		}
	}
}

func TestManyCopiesOfOnePaidMessageAddCreditsAndTimeExactlyOnce(t *testing.T) {
	w := newPlanWorld(t)
	ctx := context.Background()
	_, session := w.payNow(t, "starter", billing.IntervalMonth)
	event := paidEvent(session, 13500, "sgd")

	var wg sync.WaitGroup
	errs := make(chan error, 20)
	for range 20 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs <- w.svc.Handle(ctx, event)
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	if got := w.balance(t); got != 2000 {
		t.Fatalf("balance = %d, want 2000", got)
	}
	var started, paid int
	if err := w.pool.QueryRow(ctx, `select count(*) from public.subscription_events where user_id = $1 and event_type = 'started'`, w.user).Scan(&started); err != nil {
		t.Fatal(err)
	}
	if err := w.pool.QueryRow(ctx, `select count(*) from public.plan_payments where user_id = $1 and status = 'paid'`, w.user).Scan(&paid); err != nil {
		t.Fatal(err)
	}
	if started != 1 || paid != 1 {
		t.Fatalf("started %d times, %d paid rows", started, paid)
	}
	sub, err := w.store.SubscriptionOf(ctx, w.user)
	if err != nil || sub.Plan != "starter" || sub.Method != billing.MethodPayNow || sub.PeriodEnd == nil {
		t.Fatalf("%+v %v", sub, err)
	}
	if month := time.Now().AddDate(0, 1, 0); sub.PeriodEnd.Sub(month).Abs() > time.Minute {
		t.Fatalf("period ends %v, want about %v", sub.PeriodEnd, month)
	}
	plan, err := NewUsageStore(w.pool).Plan(ctx, w.user)
	if err != nil || plan != "starter" || !plan.Paid() {
		t.Fatalf("plan = %q %v", plan, err)
	}
}

func TestPayingAgainEarlyAddsTheNewPeriodAfterTheCurrentOne(t *testing.T) {
	w := newPlanWorld(t)
	ctx := context.Background()
	_, first := w.payNow(t, "starter", billing.IntervalMonth)
	if err := w.svc.Handle(ctx, paidEvent(first, 13500, "sgd")); err != nil {
		t.Fatal(err)
	}
	before, _ := w.store.SubscriptionOf(ctx, w.user)
	_, second := w.payNow(t, "starter", billing.IntervalYear)
	if err := w.svc.Handle(ctx, paidEvent(second, 162000, "sgd")); err != nil {
		t.Fatal(err)
	}
	after, _ := w.store.SubscriptionOf(ctx, w.user)
	if want := before.PeriodEnd.AddDate(1, 0, 0); !after.PeriodEnd.Equal(want) || after.Interval != billing.IntervalYear {
		t.Fatalf("period ends %v, want %v", after.PeriodEnd, want)
	}
	if got := w.balance(t); got != 2000+24000 {
		t.Fatalf("balance = %d", got)
	}
}

func TestAPaymentForTheWrongAmountChangesNothing(t *testing.T) {
	w := newPlanWorld(t)
	ctx := context.Background()
	p, session := w.payNow(t, "creator", billing.IntervalMonth)
	if err := w.svc.Handle(ctx, paidEvent(session, 50, "sgd")); !errors.Is(err, billing.ErrMismatch) {
		t.Fatalf("err = %v", err)
	}
	if err := w.svc.Handle(ctx, paidEvent(session, 20500, "usd")); !errors.Is(err, billing.ErrMismatch) {
		t.Fatalf("err = %v", err)
	}
	var status string
	_ = w.pool.QueryRow(ctx, `select status from public.plan_payments where id = $1`, p.ID).Scan(&status)
	plan, _ := NewUsageStore(w.pool).Plan(ctx, w.user)
	if status != "pending" || w.balance(t) != 0 || plan.Paid() {
		t.Fatalf("status %s, balance %d, plan %s", status, w.balance(t), plan)
	}
}

func TestAPayNowPlanEndsWhenItsPaidPeriodEnds(t *testing.T) {
	w := newPlanWorld(t)
	ctx := context.Background()
	_, session := w.payNow(t, "studio", billing.IntervalMonth)
	if err := w.svc.Handle(ctx, paidEvent(session, 31900, "sgd")); err != nil {
		t.Fatal(err)
	}
	if _, err := w.pool.Exec(ctx, `update public.subscriptions set current_period_end = now() - interval '1 minute' where user_id = $1`, w.user); err != nil {
		t.Fatal(err)
	}
	if plan, err := NewUsageStore(w.pool).Plan(ctx, w.user); err != nil || plan != credits.PlanFree {
		t.Fatalf("plan after the period = %q %v", plan, err)
	}
	// A card plan has no end date of its own: Stripe says when it stops.
	if _, err := w.pool.Exec(ctx, `update public.subscriptions set method = 'card' where user_id = $1`, w.user); err != nil {
		t.Fatal(err)
	}
	if plan, _ := NewUsageStore(w.pool).Plan(ctx, w.user); plan != "studio" {
		t.Fatalf("card plan = %q", plan)
	}
	if _, err := w.pool.Exec(ctx, `update public.subscriptions set plan = null where user_id = $1`, w.user); err != nil {
		t.Fatal(err)
	}
	if plan, _ := NewUsageStore(w.pool).Plan(ctx, w.user); plan != credits.PlanFree {
		t.Fatalf("a row with no plan is not a paid plan now Pro is retired, got %q", plan)
	}
}

func TestAFullRefundOfThePayNowPaymentTakesBackItsCreditsAndItsTime(t *testing.T) {
	w := newPlanWorld(t)
	ctx := context.Background()
	_, session := w.payNow(t, "starter", billing.IntervalMonth)
	if err := w.svc.Handle(ctx, paidEvent(session, 13500, "sgd")); err != nil {
		t.Fatal(err)
	}
	refund := []byte(`{"type":"charge.refunded","data":{"object":{"payment_intent":"pi_` + session + `","amount":12900,"amount_refunded":12900}}}`)
	for range 2 {
		if err := w.svc.Handle(ctx, refund); err != nil {
			t.Fatal(err)
		}
	}
	if got := w.balance(t); got != 0 {
		t.Fatalf("balance = %d", got)
	}
	if plan, _ := NewUsageStore(w.pool).Plan(ctx, w.user); plan.Paid() {
		t.Fatalf("still on %q after a full refund", plan)
	}
}

func TestManyCopiesOfOneCardInvoiceAddCreditsOnce(t *testing.T) {
	w := newPlanWorld(t)
	ctx := context.Background()
	if err := w.store.SaveSubscription(ctx, billing.Subscription{UserID: w.user, Status: "active", StripeCustomer: "cus_" + w.user[:8], StripeSubscription: "sub_" + w.user[:8], Plan: "creator", Interval: "month", Method: "card"}); err != nil {
		t.Fatal(err)
	}
	event := []byte(`{"type":"invoice.paid","data":{"object":{"id":"in_` + w.user + `","customer":"cus_` + w.user[:8] + `","amount_paid":24900,"currency":"sgd",
		"billing_reason":"subscription_cycle","parent":{"subscription_details":{"metadata":{"user_id":"` + w.user + `","plan":"creator","interval":"month","credits":"1500"}}}}}}`)
	var wg sync.WaitGroup
	errs := make(chan error, 10)
	for range 10 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs <- w.svc.Handle(ctx, event)
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	var rows int
	_ = w.pool.QueryRow(ctx, `select count(*) from public.plan_payments where user_id = $1`, w.user).Scan(&rows)
	if got := w.balance(t); got != 1500 || rows != 1 {
		t.Fatalf("balance %d, rows %d", got, rows)
	}
}

func TestAnExpiredCheckoutIsClosedAndAddsNothing(t *testing.T) {
	w := newPlanWorld(t)
	ctx := context.Background()
	p, session := w.payNow(t, "starter", billing.IntervalMonth)
	if err := w.svc.Handle(ctx, []byte(`{"type":"checkout.session.expired","data":{"object":{"id":"`+session+`"}}}`)); err != nil {
		t.Fatal(err)
	}
	var status string
	_ = w.pool.QueryRow(ctx, `select status from public.plan_payments where id = $1`, p.ID).Scan(&status)
	if status != "failed" || w.balance(t) != 0 {
		t.Fatalf("status %s balance %d", status, w.balance(t))
	}
	if list, _ := w.store.UserPlanPayments(ctx, w.user, 10); len(list) != 0 {
		t.Fatalf("a failed payment is shown as a receipt: %+v", list)
	}
}
