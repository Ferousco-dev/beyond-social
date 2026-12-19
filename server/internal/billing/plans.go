package billing

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
)

// How often a plan is paid for, and how.
const (
	IntervalMonth = "month"
	IntervalYear  = "year"
	MethodCard    = "card"
	MethodPayNow  = "paynow"
)

// ErrMismatch means Stripe reports a payment for a different amount or currency
// than the one we asked for. Nothing is granted; a person has to look at it.
var ErrMismatch = errors.New("billing: the paid amount does not match the order")

const maxPlanCredits = 1_000_000

var planIDPattern = regexp.MustCompile(`^[a-z]{3,20}$`)

// Plan is a paid plan an admin can price. Prices are in the smallest unit of the currency.
type Plan struct {
	ID              string `json:"id"`
	Name            string `json:"name"`
	CreditsPerMonth int    `json:"credits_per_month"`
	MonthCents      int    `json:"month_cents"`
	YearCents       int    `json:"year_cents"`
	Currency        string `json:"currency"`
	Enabled         bool   `json:"enabled"`
	Sort            int    `json:"sort"`
}

// Validate checks what an admin typed before it is stored or sold.
func (p Plan) Validate() error {
	switch {
	case !planIDPattern.MatchString(p.ID):
		return fmt.Errorf("%w: unknown plan", ErrInvalid)
	case strings.TrimSpace(p.Name) == "" || len([]rune(p.Name)) > 40:
		return fmt.Errorf("%w: the name must be 1 to 40 characters", ErrInvalid)
	case p.CreditsPerMonth <= 0 || p.CreditsPerMonth > maxPlanCredits:
		return fmt.Errorf("%w: credits a month must be between 1 and %d", ErrInvalid, maxPlanCredits)
	case p.MonthCents < 50 || p.MonthCents > 10_000_000:
		return fmt.Errorf("%w: the monthly price must be at least 50 cents", ErrInvalid)
	case p.YearCents < 50 || p.YearCents > 100_000_000:
		return fmt.Errorf("%w: the yearly price must be at least 50 cents", ErrInvalid)
	case len(p.Currency) != 3 || strings.ToLower(p.Currency) != p.Currency:
		return fmt.Errorf("%w: use a three letter lowercase currency such as sgd", ErrInvalid)
	}
	return nil
}

// PriceFor is what one payment for the interval costs.
func (p Plan) PriceFor(interval string) int {
	if interval == IntervalYear {
		return p.YearCents
	}
	return p.MonthCents
}

// CreditsFor is what one payment for the interval adds: a year adds twelve months at once.
func (p Plan) CreditsFor(interval string) int {
	if interval == IntervalYear {
		return p.CreditsPerMonth * 12
	}
	return p.CreditsPerMonth
}

// PlanRequest is what a member picks on the pricing page. It names a plan; the
// price always comes from our own table, never from the browser.
type PlanRequest struct {
	Plan     string `json:"plan"`
	Interval string `json:"interval"`
	Method   string `json:"method"`
}

func (r PlanRequest) validate() error {
	if !planIDPattern.MatchString(r.Plan) {
		return fmt.Errorf("%w: unknown plan", ErrInvalid)
	}
	if r.Interval != IntervalMonth && r.Interval != IntervalYear {
		return fmt.Errorf("%w: pay monthly or yearly", ErrInvalid)
	}
	if r.Method != MethodCard && r.Method != MethodPayNow {
		return fmt.Errorf("%w: pay by card or PayNow", ErrInvalid)
	}
	return nil
}

// PlanPayment is one payment for a plan: a PayNow checkout or a paid card invoice.
type PlanPayment struct {
	ID             string     `json:"id"`
	UserID         string     `json:"-"`
	Plan           string     `json:"plan"`
	PlanName       string     `json:"plan_name"`
	Interval       string     `json:"interval"`
	Method         string     `json:"method"`
	Credits        int        `json:"credits"`
	AmountCents    int        `json:"amount_cents"`
	Currency       string     `json:"currency"`
	Status         string     `json:"status"`
	CreditsRemoved int        `json:"credits_removed"`
	PeriodEnd      *time.Time `json:"period_end,omitempty"`
	CreatedAt      time.Time  `json:"created_at"`
	PaidAt         *time.Time `json:"paid_at,omitempty"`
}

// PlanStore keeps plans and what was paid for them.
type PlanStore interface {
	Plans(ctx context.Context, enabledOnly bool) ([]Plan, error)
	PlanByID(ctx context.Context, id string) (Plan, error)
	SavePlan(ctx context.Context, p Plan, actor string) (Plan, error)

	CreatePlanPayment(ctx context.Context, p PlanPayment) (PlanPayment, error)
	AttachPlanSession(ctx context.Context, paymentID, sessionID string) error
	// SettlePlanPayment marks a PayNow checkout paid and starts or extends the
	// member's plan in one step. Only a pending payment whose amount and currency
	// match is settled (ErrMismatch otherwise); a repeat returns it as it stands.
	SettlePlanPayment(ctx context.Context, sessionID, intent string, amountCents int, currency string, now time.Time) (PlanPayment, error)
	// RecordPlanInvoice stores a paid card invoice once and returns the stored row.
	RecordPlanInvoice(ctx context.Context, p PlanPayment, invoiceID, intent string) (PlanPayment, error)
	// CloseCheckout marks a pending checkout, pack or plan, that failed or expired.
	CloseCheckout(ctx context.Context, sessionID string) error
	PlanPaymentByIntent(ctx context.Context, intent string) (PlanPayment, error)
	// AddPlanRemoved records credits taken back. A full refund of a PayNow
	// payment also ends the period it paid for.
	AddPlanRemoved(ctx context.Context, paymentID string, credits int, fullyRefunded bool) error
	UserPlanPayments(ctx context.Context, userID string, limit int) ([]PlanPayment, error)
}

// PlanCheckoutInput opens a one-time PayNow page for a month or a year of a plan.
type PlanCheckoutInput struct {
	PaymentID, UserID, Email, PlanName, Interval string
	AmountCents                                  int
	Currency, SuccessURL, CancelURL              string
	Tax                                          bool
}

// WithPlans turns on the paid plans.
func (s *Service) WithPlans(p PlanStore) *Service {
	s.plans = p
	return s
}

func (s *Service) Plans(ctx context.Context, enabledOnly bool) ([]Plan, error) {
	if s.plans == nil {
		return []Plan{}, nil
	}
	return s.plans.Plans(ctx, enabledOnly)
}

func (s *Service) SavePlan(ctx context.Context, p Plan, actor string) (Plan, error) {
	if s.plans == nil {
		return Plan{}, ErrUnavailable
	}
	p.Name, p.Currency = strings.TrimSpace(p.Name), strings.ToLower(strings.TrimSpace(p.Currency))
	if err := p.Validate(); err != nil {
		return Plan{}, err
	}
	if _, err := s.plans.PlanByID(ctx, p.ID); err != nil {
		return Plan{}, err
	}
	return s.plans.SavePlan(ctx, p, actor)
}

func (s *Service) PlanPayments(ctx context.Context, userID string) ([]PlanPayment, error) {
	if s.plans == nil {
		return []PlanPayment{}, nil
	}
	return s.plans.UserPlanPayments(ctx, userID, 50)
}

// activeAt says whether a membership is in force. A card membership lasts while
// Stripe keeps it active (with a few days of grace while a card is retried); a
// PayNow one lasts until the end of the period that was paid for.
func (sub Subscription) activeAt(now time.Time) bool {
	switch sub.Status {
	case "active", "trialing":
		return sub.Method != MethodPayNow || (sub.PeriodEnd != nil && sub.PeriodEnd.After(now))
	case "past_due":
		return sub.PeriodEnd == nil || sub.PeriodEnd.Add(72*time.Hour).After(now)
	}
	return false
}

// Subscribe opens the Stripe page for a plan. A card starts a subscription that
// renews by itself. PayNow cannot renew by itself, so it pays for one period,
// and paying again for the same plan adds a period on to the end of this one.
func (s *Service) Subscribe(ctx context.Context, userID, email string, req PlanRequest) (string, error) {
	if s.gateway == nil || s.plans == nil {
		return "", ErrUnavailable
	}
	if err := req.validate(); err != nil {
		return "", err
	}
	plan, err := s.plans.PlanByID(ctx, req.Plan)
	if err != nil {
		return "", err
	}
	if !plan.Enabled {
		return "", ErrNotFound
	}
	existing, err := s.store.SubscriptionOf(ctx, userID)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return "", err
	}
	active := err == nil && existing.activeAt(time.Now())
	price := plan.PriceFor(req.Interval)
	var url string
	switch req.Method {
	case MethodCard:
		// A second card subscription would bill twice. A card that failed is fixed in the portal instead.
		if active {
			return "", ErrAlreadyPro
		}
		_, url, err = s.gateway.CreateSubscription(ctx, SubscribeInput{
			UserID: userID, Email: email, Customer: existing.StripeCustomer, Plan: plan.ID, PlanName: plan.Name,
			Interval: req.Interval, Credits: plan.CreditsFor(req.Interval), PriceCents: price, Currency: plan.Currency,
			SuccessURL: s.appURL + "/welcome?purchase=plan", CancelURL: s.appURL + "/pricing", Tax: s.taxOn(ctx),
		})
	case MethodPayNow:
		if plan.Currency != "sgd" {
			return "", fmt.Errorf("%w: PayNow takes Singapore dollars only", ErrInvalid)
		}
		if active && (existing.Method != MethodPayNow || existing.Plan != plan.ID) {
			return "", ErrAlreadyPro
		}
		url, err = s.payNowCheckout(ctx, userID, email, plan, req.Interval)
	}
	if provider.Code(err) == provider.CodeNotConfigured {
		return "", ErrUnavailable
	}
	return url, err
}

func (s *Service) payNowCheckout(ctx context.Context, userID, email string, plan Plan, interval string) (string, error) {
	payment, err := s.plans.CreatePlanPayment(ctx, PlanPayment{
		UserID: userID, Plan: plan.ID, PlanName: plan.Name, Interval: interval, Method: MethodPayNow,
		Credits: plan.CreditsFor(interval), AmountCents: plan.PriceFor(interval), Currency: plan.Currency,
	})
	if err != nil {
		return "", err
	}
	sessionID, url, err := s.gateway.CreatePlanCheckout(ctx, PlanCheckoutInput{
		PaymentID: payment.ID, UserID: userID, Email: email, PlanName: plan.Name, Interval: interval,
		AmountCents: payment.AmountCents, Currency: payment.Currency,
		SuccessURL: s.appURL + "/welcome?purchase=plan", CancelURL: s.appURL + "/pricing", Tax: s.taxOn(ctx),
	})
	if err != nil {
		return "", err
	}
	if err := s.plans.AttachPlanSession(ctx, payment.ID, sessionID); err != nil {
		return "", err
	}
	return url, nil
}

// planPaid settles a PayNow checkout and adds its credits. Any number of repeats
// of the same message add the credits only once.
func (s *Service) planPaid(ctx context.Context, sessionID, intent string, amountCents int, currency string) error {
	if s.plans == nil {
		return ErrNotFound
	}
	payment, err := s.plans.SettlePlanPayment(ctx, sessionID, intent, amountCents, strings.ToLower(currency), time.Now())
	if err != nil {
		return err
	}
	if payment.Status != "paid" {
		return nil
	}
	return s.grantPlanCredits(ctx, payment)
}

func (s *Service) grantPlanCredits(ctx context.Context, payment PlanPayment) error {
	applied, err := s.credits.Purchase(ctx, payment.UserID, payment.Credits, "plan:"+payment.ID,
		fmt.Sprintf("%s plan, one %s", payment.PlanName, payment.Interval))
	if err != nil {
		return err
	}
	if applied && s.notify != nil {
		s.notify.ProStarted(payment.UserID)
	}
	return nil
}

// checkoutClosed records a checkout that failed or expired, so it does not sit pending.
func (s *Service) checkoutClosed(ctx context.Context, sessionID string) error {
	if s.plans == nil || sessionID == "" {
		return nil
	}
	return s.plans.CloseCheckout(ctx, sessionID)
}

// planInvoicePaid adds a card member's credits for a paid renewal. The plan,
// interval and credits come from the metadata our own server put on the
// subscription when it was created; only our Stripe key can set that metadata.
func (s *Service) planInvoicePaid(ctx context.Context, o invoiceObject, userID string) error {
	if s.plans == nil || o.AmountPaid <= 0 {
		return nil
	}
	if o.BillingReason != "subscription_create" && o.BillingReason != "subscription_cycle" {
		return nil
	}
	meta := o.planMetadata()
	if meta.Plan == "" {
		// The old single Pro plan has no credits to add.
		return nil
	}
	if meta.Interval != IntervalMonth && meta.Interval != IntervalYear {
		return fmt.Errorf("%w: invoice %s has no plan interval", ErrInvalid, o.ID)
	}
	plan, err := s.plans.PlanByID(ctx, meta.Plan)
	if err != nil {
		return err
	}
	credits := plan.CreditsFor(meta.Interval)
	if n, err := strconv.Atoi(meta.Credits); err == nil && n > 0 && n <= maxPlanCredits*12 {
		credits = n
	}
	payment, err := s.plans.RecordPlanInvoice(ctx, PlanPayment{
		UserID: userID, Plan: plan.ID, PlanName: plan.Name, Interval: meta.Interval, Method: MethodCard,
		Credits: credits, AmountCents: o.AmountPaid, Currency: strings.ToLower(o.Currency),
	}, o.ID, o.PaymentIntent)
	if err != nil {
		return err
	}
	return s.grantPlanCredits(ctx, payment)
}

// planRefunded takes back the share of a plan payment's credits that matches
// the share of money returned, as pack refunds do.
func (s *Service) planRefunded(ctx context.Context, intent string, amount, refunded int) error {
	if s.plans == nil {
		return ErrNotFound
	}
	payment, err := s.plans.PlanPaymentByIntent(ctx, intent)
	if err != nil {
		return err
	}
	refunded = min(refunded, amount)
	want := payment.Credits*refunded/amount - payment.CreditsRemoved
	full := refunded == amount
	if want <= 0 {
		return s.plans.AddPlanRemoved(ctx, payment.ID, 0, full)
	}
	took, err := s.credits.Clawback(ctx, payment.UserID, want, fmt.Sprintf("refund:plan:%s:%d:%d", payment.ID, refunded, payment.CreditsRemoved), "plan payment refunded")
	if err != nil {
		return err
	}
	if took < want {
		slog.Warn("a plan refund could not take back all its credits: they were already spent", "payment", payment.ID, "wanted", want, "took", took)
	}
	return s.plans.AddPlanRemoved(ctx, payment.ID, took, full)
}
