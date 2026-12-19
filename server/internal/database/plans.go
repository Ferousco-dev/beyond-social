package database

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/billing"
	"github.com/jackc/pgx/v5"
)

const planColumns = `id, name, credits_per_month, month_cents, year_cents, currency, enabled, sort`

func scanPlan(row pgx.Row) (billing.Plan, error) {
	var p billing.Plan
	err := row.Scan(&p.ID, &p.Name, &p.CreditsPerMonth, &p.MonthCents, &p.YearCents, &p.Currency, &p.Enabled, &p.Sort)
	if errors.Is(err, pgx.ErrNoRows) {
		return p, billing.ErrNotFound
	}
	return p, err
}

func (s *BillingStore) Plans(ctx context.Context, enabledOnly bool) ([]billing.Plan, error) {
	rows, err := s.pool.Query(ctx, `select `+planColumns+` from public.plans where enabled or not $1 order by sort, month_cents`, enabledOnly)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []billing.Plan{}
	for rows.Next() {
		p, err := scanPlan(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (s *BillingStore) PlanByID(ctx context.Context, id string) (billing.Plan, error) {
	return scanPlan(s.pool.QueryRow(ctx, `select `+planColumns+` from public.plans where id = $1`, id))
}

func (s *BillingStore) SavePlan(ctx context.Context, p billing.Plan, actor string) (billing.Plan, error) {
	return scanPlan(s.pool.QueryRow(ctx, `
		update public.plans set name = $2, credits_per_month = $3, month_cents = $4, year_cents = $5, currency = $6,
			enabled = $7, sort = $8, updated_by = nullif($9, '')::uuid, updated_at = now()
		where id = $1 returning `+planColumns,
		p.ID, p.Name, p.CreditsPerMonth, p.MonthCents, p.YearCents, p.Currency, p.Enabled, p.Sort, actor))
}

const planPaymentColumns = `id::text, user_id::text, plan, plan_name, billing_interval, method, credits, amount_cents, currency,
	status, credits_removed, period_end, created_at, paid_at`

func scanPlanPayment(row pgx.Row) (billing.PlanPayment, error) {
	var p billing.PlanPayment
	err := row.Scan(&p.ID, &p.UserID, &p.Plan, &p.PlanName, &p.Interval, &p.Method, &p.Credits, &p.AmountCents, &p.Currency,
		&p.Status, &p.CreditsRemoved, &p.PeriodEnd, &p.CreatedAt, &p.PaidAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return p, billing.ErrNotFound
	}
	return p, err
}

func (s *BillingStore) CreatePlanPayment(ctx context.Context, p billing.PlanPayment) (billing.PlanPayment, error) {
	return scanPlanPayment(s.pool.QueryRow(ctx, `
		insert into public.plan_payments (user_id, plan, plan_name, billing_interval, method, credits, amount_cents, currency)
		values ($1, $2, $3, $4, $5, $6, $7, $8) returning `+planPaymentColumns,
		p.UserID, p.Plan, p.PlanName, p.Interval, p.Method, p.Credits, p.AmountCents, p.Currency))
}

func (s *BillingStore) AttachPlanSession(ctx context.Context, paymentID, sessionID string) error {
	_, err := s.pool.Exec(ctx, `update public.plan_payments set stripe_session_id = $2 where id = $1 and stripe_session_id is null`, paymentID, sessionID)
	return err
}

func addInterval(t time.Time, interval string) time.Time {
	if interval == billing.IntervalYear {
		return t.AddDate(1, 0, 0)
	}
	return t.AddDate(0, 1, 0)
}

// SettlePlanPayment does everything a paid PayNow checkout changes in one
// transaction, with the payment row locked, so two copies of Stripe's message
// arriving together settle it exactly once.
func (s *BillingStore) SettlePlanPayment(ctx context.Context, sessionID, intent string, amountCents int, currency string, now time.Time) (billing.PlanPayment, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return billing.PlanPayment{}, err
	}
	defer tx.Rollback(ctx)

	payment, err := scanPlanPayment(tx.QueryRow(ctx, `select `+planPaymentColumns+` from public.plan_payments where stripe_session_id = $1 for update`, sessionID))
	if err != nil {
		return payment, err
	}
	if payment.Status == "paid" || payment.Status == "refunded" {
		return payment, tx.Commit(ctx)
	}
	if payment.Method != billing.MethodPayNow || payment.AmountCents != amountCents || payment.Currency != currency {
		return payment, fmt.Errorf("%w: plan payment %s", billing.ErrMismatch, payment.ID)
	}

	var current struct {
		status, plan, method string
		end                  *time.Time
	}
	err = tx.QueryRow(ctx, `
		select status, coalesce(plan, ''), method, current_period_end from public.subscriptions where user_id = $1 for update`, payment.UserID).
		Scan(&current.status, &current.plan, &current.method, &current.end)
	exists := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return payment, err
	}
	// Paying again before the period ends adds the new period on to the end of it.
	start := now.UTC()
	renewing := exists && current.status == "active" && current.method == billing.MethodPayNow &&
		current.plan == payment.Plan && current.end != nil && current.end.After(start)
	if renewing {
		start = *current.end
	}
	end := addInterval(start, payment.Interval)

	payment, err = scanPlanPayment(tx.QueryRow(ctx, `
		update public.plan_payments
		set status = 'paid', payment_intent = nullif($2, ''), period_start = $3, period_end = $4, paid_at = $5
		where id = $1 returning `+planPaymentColumns, payment.ID, intent, start, end, now))
	if err != nil {
		return payment, err
	}
	if _, err := tx.Exec(ctx, `
		insert into public.subscriptions (user_id, status, plan, billing_interval, method, current_period_end)
		values ($1, 'active', $2, $3, 'paynow', $4)
		on conflict (user_id) do update set
			status = 'active', plan = excluded.plan, billing_interval = excluded.billing_interval, method = 'paynow',
			stripe_subscription = null, current_period_end = excluded.current_period_end, updated_at = now()`,
		payment.UserID, payment.Plan, payment.Interval, end); err != nil {
		return payment, err
	}
	eventType := "started"
	if renewing {
		eventType = "renewed"
	}
	if _, err := tx.Exec(ctx, `
		insert into public.subscription_events (user_id, event_type, status, period_end, amount_cents, currency)
		values ($1, $2, 'active', $3, $4, $5)`, payment.UserID, eventType, end, payment.AmountCents, payment.Currency); err != nil {
		return payment, err
	}
	return payment, tx.Commit(ctx)
}

func (s *BillingStore) RecordPlanInvoice(ctx context.Context, p billing.PlanPayment, invoiceID, intent string) (billing.PlanPayment, error) {
	stored, err := scanPlanPayment(s.pool.QueryRow(ctx, `
		insert into public.plan_payments (user_id, plan, plan_name, billing_interval, method, credits, amount_cents, currency,
			status, stripe_invoice, payment_intent, paid_at)
		values ($1, $2, $3, $4, 'card', $5, $6, $7, 'paid', $8, nullif($9, ''), now())
		on conflict (stripe_invoice) do nothing returning `+planPaymentColumns,
		p.UserID, p.Plan, p.PlanName, p.Interval, p.Credits, p.AmountCents, p.Currency, invoiceID, intent))
	if errors.Is(err, billing.ErrNotFound) {
		return scanPlanPayment(s.pool.QueryRow(ctx, `select `+planPaymentColumns+` from public.plan_payments where stripe_invoice = $1`, invoiceID))
	}
	return stored, err
}

func (s *BillingStore) CloseCheckout(ctx context.Context, sessionID string) error {
	if _, err := s.pool.Exec(ctx, `update public.plan_payments set status = 'failed' where stripe_session_id = $1 and status = 'pending'`, sessionID); err != nil {
		return err
	}
	_, err := s.pool.Exec(ctx, `update public.payments set status = 'failed' where stripe_session_id = $1 and status = 'pending'`, sessionID)
	return err
}

func (s *BillingStore) PlanPaymentByIntent(ctx context.Context, intent string) (billing.PlanPayment, error) {
	return scanPlanPayment(s.pool.QueryRow(ctx, `select `+planPaymentColumns+` from public.plan_payments where payment_intent = $1`, intent))
}

// AddPlanRemoved records credits taken back. When a PayNow payment is refunded in
// full and it paid for the member's latest period, the plan goes back to where it
// stood before that payment.
func (s *BillingStore) AddPlanRemoved(ctx context.Context, paymentID string, credits int, fullyRefunded bool) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var userID, method string
	var start, end *time.Time
	err = tx.QueryRow(ctx, `
		update public.plan_payments
		set credits_removed = credits_removed + $2, status = case when $3 then 'refunded' else status end
		where id = $1 returning user_id::text, method, period_start, period_end`, paymentID, credits, fullyRefunded).
		Scan(&userID, &method, &start, &end)
	if errors.Is(err, pgx.ErrNoRows) {
		return billing.ErrNotFound
	}
	if err != nil {
		return err
	}
	if fullyRefunded && method == billing.MethodPayNow && start != nil && end != nil {
		if _, err := tx.Exec(ctx, `
			update public.subscriptions set current_period_end = $3, updated_at = now()
			where user_id = $1 and method = 'paynow' and current_period_end = $2`, userID, end, start); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (s *BillingStore) UserPlanPayments(ctx context.Context, userID string, limit int) ([]billing.PlanPayment, error) {
	rows, err := s.pool.Query(ctx, `
		select `+planPaymentColumns+` from public.plan_payments
		where user_id = $1 and status in ('paid', 'refunded') order by created_at desc limit $2`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []billing.PlanPayment{}
	for rows.Next() {
		p, err := scanPlanPayment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
