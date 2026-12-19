package billing

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
)

type memPlans struct {
	plans    map[string]Plan
	payments map[string]*PlanPayment
	sessions map[string]string
	intents  map[string]string
	invoices map[string]string
}

func newMemPlans() *memPlans {
	return &memPlans{
		plans: map[string]Plan{
			"starter": {ID: "starter", Name: "Starter", CreditsPerMonth: 600, MonthCents: 12900, YearCents: 142800, Currency: "sgd", Enabled: true},
			"creator": {ID: "creator", Name: "Creator", CreditsPerMonth: 1500, MonthCents: 24900, YearCents: 262800, Currency: "sgd", Enabled: true},
			"usdplan": {ID: "usdplan", Name: "Dollar", CreditsPerMonth: 10, MonthCents: 1000, YearCents: 10000, Currency: "usd", Enabled: true},
			"retired": {ID: "retired", Name: "Retired", CreditsPerMonth: 10, MonthCents: 1000, YearCents: 10000, Currency: "sgd"},
		},
		payments: map[string]*PlanPayment{}, sessions: map[string]string{}, intents: map[string]string{}, invoices: map[string]string{},
	}
}

func (m *memPlans) Plans(context.Context, bool) ([]Plan, error) { return nil, nil }
func (m *memPlans) PlanByID(_ context.Context, id string) (Plan, error) {
	p, ok := m.plans[id]
	if !ok {
		return Plan{}, ErrNotFound
	}
	return p, nil
}
func (m *memPlans) SavePlan(_ context.Context, p Plan, _ string) (Plan, error) {
	m.plans[p.ID] = p
	return p, nil
}
func (m *memPlans) CreatePlanPayment(_ context.Context, p PlanPayment) (PlanPayment, error) {
	p.ID = fmt.Sprintf("pp-%d", len(m.payments)+1)
	p.Status = "pending"
	m.payments[p.ID] = &p
	return p, nil
}
func (m *memPlans) AttachPlanSession(_ context.Context, id, session string) error {
	m.sessions[session] = id
	return nil
}
func (m *memPlans) SettlePlanPayment(_ context.Context, session, intent string, amount int, currency string, now time.Time) (PlanPayment, error) {
	id, ok := m.sessions[session]
	if !ok {
		return PlanPayment{}, ErrNotFound
	}
	p := m.payments[id]
	if p.Status == "paid" || p.Status == "refunded" {
		return *p, nil
	}
	if p.AmountCents != amount || p.Currency != currency {
		return *p, ErrMismatch
	}
	end := now.AddDate(0, 1, 0)
	p.Status, p.PeriodEnd = "paid", &end
	if intent != "" {
		m.intents[intent] = id
	}
	return *p, nil
}
func (m *memPlans) RecordPlanInvoice(_ context.Context, p PlanPayment, invoice, intent string) (PlanPayment, error) {
	if id, ok := m.invoices[invoice]; ok {
		return *m.payments[id], nil
	}
	p.ID = fmt.Sprintf("pp-%d", len(m.payments)+1)
	p.Status = "paid"
	m.payments[p.ID] = &p
	m.invoices[invoice] = p.ID
	if intent != "" {
		m.intents[intent] = p.ID
	}
	return p, nil
}
func (m *memPlans) CloseCheckout(_ context.Context, session string) error {
	if id, ok := m.sessions[session]; ok && m.payments[id].Status == "pending" {
		m.payments[id].Status = "failed"
	}
	return nil
}
func (m *memPlans) PlanPaymentByIntent(_ context.Context, intent string) (PlanPayment, error) {
	id, ok := m.intents[intent]
	if !ok {
		return PlanPayment{}, ErrNotFound
	}
	return *m.payments[id], nil
}
func (m *memPlans) AddPlanRemoved(_ context.Context, id string, n int, full bool) error {
	p := m.payments[id]
	p.CreditsRemoved += n
	if full {
		p.Status = "refunded"
	}
	return nil
}
func (m *memPlans) UserPlanPayments(context.Context, string, int) ([]PlanPayment, error) {
	return nil, nil
}

func plansOf(svc *Service) *memPlans { return svc.plans.(*memPlans) }

func paidSession(session string, subtotal int, currency string) []byte {
	return []byte(fmt.Sprintf(`{"type":"checkout.session.completed","data":{"object":{"id":%q,"mode":"payment","payment_status":"paid",
		"payment_intent":"pi_%s","amount_subtotal":%d,"currency":%q,"metadata":{"plan_payment_id":"x"}}}}`, session, session, subtotal, currency))
}

func TestAPlanRequestOnlyTakesKnownValues(t *testing.T) {
	svc, _, _, gateway := setup()
	for name, req := range map[string]PlanRequest{
		"path in plan":   {Plan: "../starter", Interval: IntervalMonth, Method: MethodCard},
		"no plan":        {Interval: IntervalMonth, Method: MethodCard},
		"weekly":         {Plan: "starter", Interval: "week", Method: MethodCard},
		"unknown method": {Plan: "starter", Interval: IntervalMonth, Method: "crypto"},
	} {
		if _, err := svc.Subscribe(context.Background(), "u1", "", req); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if _, err := svc.Subscribe(context.Background(), "u1", "", PlanRequest{Plan: "nosuch", Interval: IntervalMonth, Method: MethodCard}); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown plan: %v", err)
	}
	if _, err := svc.Subscribe(context.Background(), "u1", "", PlanRequest{Plan: "retired", Interval: IntervalMonth, Method: MethodCard}); !errors.Is(err, ErrNotFound) {
		t.Errorf("a plan that is not for sale: %v", err)
	}
	if gateway.sub.UserID != "" || gateway.planIn.PaymentID != "" {
		t.Fatalf("a refused request still opened Stripe: %+v %+v", gateway.sub, gateway.planIn)
	}
}

func TestPayNowPaysForOnePeriodAtThePlansOwnPrice(t *testing.T) {
	svc, _, _, gateway := setup()
	url, err := svc.Subscribe(context.Background(), "u1", "a@example.com", PlanRequest{Plan: "starter", Interval: IntervalYear, Method: MethodPayNow})
	if err != nil || !strings.HasPrefix(url, "https://checkout.stripe.com/") {
		t.Fatalf("%q %v", url, err)
	}
	in := gateway.planIn
	if in.AmountCents != 142800 || in.Currency != "sgd" || in.Interval != IntervalYear || in.UserID != "u1" {
		t.Fatalf("input = %+v", in)
	}
	stored := plansOf(svc).payments[in.PaymentID]
	if stored.Credits != 7200 || stored.AmountCents != 142800 || stored.Status != "pending" || plansOf(svc).sessions["cs_plan_"+in.PaymentID] != in.PaymentID {
		t.Fatalf("stored = %+v", stored)
	}
	if _, err := svc.Subscribe(context.Background(), "u1", "", PlanRequest{Plan: "usdplan", Interval: IntervalMonth, Method: MethodPayNow}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("PayNow for a plan not in Singapore dollars: %v", err)
	}
}

func TestPayNowRenewsTheSamePlanButNeverRunsBesideACardPlan(t *testing.T) {
	svc, store, _, _ := setup()
	ctx := context.Background()
	future := time.Now().Add(10 * 24 * time.Hour)
	store.subs["u1"] = Subscription{UserID: "u1", Status: "active", Method: MethodCard, Plan: "starter"}
	if _, err := svc.Subscribe(ctx, "u1", "", PlanRequest{Plan: "starter", Interval: IntervalMonth, Method: MethodPayNow}); !errors.Is(err, ErrAlreadyPro) {
		t.Fatalf("PayNow beside a card plan: %v", err)
	}
	store.subs["u1"] = Subscription{UserID: "u1", Status: "active", Method: MethodPayNow, Plan: "starter", PeriodEnd: &future}
	if _, err := svc.Subscribe(ctx, "u1", "", PlanRequest{Plan: "starter", Interval: IntervalMonth, Method: MethodPayNow}); err != nil {
		t.Fatalf("renewing the same plan: %v", err)
	}
	if _, err := svc.Subscribe(ctx, "u1", "", PlanRequest{Plan: "creator", Interval: IntervalMonth, Method: MethodPayNow}); !errors.Is(err, ErrAlreadyPro) {
		t.Fatalf("a second plan during a paid period: %v", err)
	}
	if _, err := svc.Subscribe(ctx, "u1", "", starterMonthByCard); !errors.Is(err, ErrAlreadyPro) {
		t.Fatalf("a card plan during a paid PayNow period: %v", err)
	}
	past := time.Now().Add(-time.Hour)
	store.subs["u1"] = Subscription{UserID: "u1", Status: "active", Method: MethodPayNow, Plan: "starter", PeriodEnd: &past}
	if _, err := svc.Subscribe(ctx, "u1", "", starterMonthByCard); err != nil {
		t.Fatalf("after the PayNow period ended: %v", err)
	}
}

func TestAPaidPayNowCheckoutAddsItsCreditsOnceHoweverOftenStripeRepeatsIt(t *testing.T) {
	svc, _, credits, gateway := setup()
	ctx := context.Background()
	if _, err := svc.Subscribe(ctx, "u1", "", PlanRequest{Plan: "starter", Interval: IntervalMonth, Method: MethodPayNow}); err != nil {
		t.Fatal(err)
	}
	session := "cs_plan_" + gateway.planIn.PaymentID
	for range 3 {
		if err := svc.Handle(ctx, paidSession(session, 12900, "sgd")); err != nil {
			t.Fatal(err)
		}
	}
	if credits.balance != 600 {
		t.Fatalf("balance = %d, want 600", credits.balance)
	}
}

func TestAPlanPaymentForTheWrongAmountAddsNothing(t *testing.T) {
	for name, event := range map[string][]byte{
		"less money":     paidSession("cs_plan_pp-1", 100, "sgd"),
		"other currency": paidSession("cs_plan_pp-1", 12900, "usd"),
		"no amount":      []byte(`{"type":"checkout.session.completed","data":{"object":{"id":"cs_plan_pp-1","mode":"payment","payment_status":"paid","metadata":{"plan_payment_id":"pp-1"}}}}`),
	} {
		t.Run(name, func(t *testing.T) {
			svc, _, credits, _ := setup()
			ctx := context.Background()
			if _, err := svc.Subscribe(ctx, "u1", "", PlanRequest{Plan: "starter", Interval: IntervalMonth, Method: MethodPayNow}); err != nil {
				t.Fatal(err)
			}
			if err := svc.Handle(ctx, event); !errors.Is(err, ErrMismatch) {
				t.Fatalf("err = %v", err)
			}
			if credits.balance != 0 || plansOf(svc).payments["pp-1"].Status != "pending" {
				t.Fatalf("balance %d, status %s", credits.balance, plansOf(svc).payments["pp-1"].Status)
			}
		})
	}
}

func TestAPackPaidForTheWrongAmountAddsNothing(t *testing.T) {
	svc, _, credits, _ := setup()
	ctx := context.Background()
	if _, err := svc.Checkout(ctx, "u1", "", "p1"); err != nil {
		t.Fatal(err)
	}
	cheap := []byte(`{"type":"checkout.session.completed","data":{"object":{"id":"cs_test_1","mode":"payment","payment_status":"paid","amount_subtotal":1,"currency":"usd"}}}`)
	if err := svc.Handle(ctx, cheap); !errors.Is(err, ErrMismatch) || credits.balance != 0 {
		t.Fatalf("err %v, balance %d", err, credits.balance)
	}
	right := []byte(`{"type":"checkout.session.completed","data":{"object":{"id":"cs_test_1","mode":"payment","payment_status":"paid","amount_subtotal":1000,"currency":"usd"}}}`)
	if err := svc.Handle(ctx, right); err != nil || credits.balance != 200 {
		t.Fatalf("err %v, balance %d", err, credits.balance)
	}
}

func TestAnExpiredOrFailedCheckoutIsClosed(t *testing.T) {
	svc, _, credits, gateway := setup()
	ctx := context.Background()
	if _, err := svc.Subscribe(ctx, "u1", "", PlanRequest{Plan: "starter", Interval: IntervalMonth, Method: MethodPayNow}); err != nil {
		t.Fatal(err)
	}
	session := "cs_plan_" + gateway.planIn.PaymentID
	for _, kind := range []string{"checkout.session.expired", "checkout.session.async_payment_failed"} {
		if err := svc.Handle(ctx, []byte(`{"type":"`+kind+`","data":{"object":{"id":"`+session+`"}}}`)); err != nil {
			t.Fatal(err)
		}
	}
	if plansOf(svc).payments[gateway.planIn.PaymentID].Status != "failed" || credits.balance != 0 {
		t.Fatalf("payment %+v, balance %d", plansOf(svc).payments[gateway.planIn.PaymentID], credits.balance)
	}
}

func invoiceEvent(id, reason, metadata string) []byte {
	return []byte(`{"type":"invoice.paid","data":{"object":{"id":"` + id + `","customer":"cus_1","amount_paid":24900,"currency":"sgd",
		"billing_reason":"` + reason + `","payment_intent":"pi_` + id + `","parent":{"subscription_details":{"metadata":` + metadata + `}}}}}`)
}

func TestEachPaidCardRenewalAddsTheCreditsTheMemberSignedUpFor(t *testing.T) {
	svc, store, credits, _ := setup()
	ctx := context.Background()
	store.subs["u1"] = Subscription{UserID: "u1", Status: "active", StripeCustomer: "cus_1", Method: MethodCard}
	meta := `{"user_id":"u1","plan":"creator","interval":"month","credits":"1500"}`
	for range 2 {
		if err := svc.Handle(ctx, invoiceEvent("in_1", "subscription_create", meta)); err != nil {
			t.Fatal(err)
		}
	}
	if err := svc.Handle(ctx, invoiceEvent("in_2", "subscription_cycle", meta)); err != nil {
		t.Fatal(err)
	}
	if credits.balance != 3000 {
		t.Fatalf("balance = %d, want two months of 1500", credits.balance)
	}
	// A plan change or a manual invoice is not a new month of credits.
	if err := svc.Handle(ctx, invoiceEvent("in_3", "subscription_update", meta)); err != nil || credits.balance != 3000 {
		t.Fatalf("an update invoice: %v %d", err, credits.balance)
	}
	// The old Pro plan has no plan in its metadata and adds nothing.
	if err := svc.Handle(ctx, invoiceEvent("in_4", "subscription_cycle", `{"user_id":"u1"}`)); err != nil || credits.balance != 3000 {
		t.Fatalf("an old Pro invoice: %v %d", err, credits.balance)
	}
	// A refund takes the credits of that renewal back.
	refund := []byte(`{"type":"charge.refunded","data":{"object":{"payment_intent":"pi_in_2","amount":24900,"amount_refunded":24900}}}`)
	if err := svc.Handle(ctx, refund); err != nil || credits.balance != 1500 {
		t.Fatalf("refund: %v %d", err, credits.balance)
	}
}

func TestTheFirstInvoiceCountsEvenBeforeTheCheckoutMessage(t *testing.T) {
	svc, store, credits, _ := setup()
	if err := svc.Handle(context.Background(), invoiceEvent("in_1", "subscription_create", `{"user_id":"u9","plan":"starter","interval":"year","credits":"7200"}`)); err != nil {
		t.Fatal(err)
	}
	if credits.balance != 7200 || len(store.invoices) != 1 || store.invoices[0].UserID != "u9" {
		t.Fatalf("balance %d, invoices %+v", credits.balance, store.invoices)
	}
}

func TestLateNewsOfAnOldCardPlanDoesNotEndAPaidPayNowPeriod(t *testing.T) {
	svc, store, _, _ := setup()
	future := time.Now().Add(20 * 24 * time.Hour)
	store.subs["u1"] = Subscription{UserID: "u1", Status: "active", Method: MethodPayNow, Plan: "starter", PeriodEnd: &future, StripeCustomer: "cus_1"}
	late := []byte(`{"type":"customer.subscription.deleted","data":{"object":{"id":"sub_old","customer":"cus_1","status":"canceled","metadata":{"user_id":"u1"}}}}`)
	if err := svc.Handle(context.Background(), late); err != nil {
		t.Fatal(err)
	}
	if got := store.subs["u1"]; got.Status != "active" || got.Method != MethodPayNow {
		t.Fatalf("the PayNow plan was changed: %+v", got)
	}
}

func TestStripeFormsLockEachPlanToItsPaymentMethod(t *testing.T) {
	var form url.Values
	var key string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		form, _ = url.ParseQuery(string(raw))
		key = r.Header.Get("Idempotency-Key")
		_, _ = w.Write([]byte(`{"id":"cs_1","url":"https://checkout.stripe.com/c/pay/cs_1"}`))
	}))
	defer server.Close()
	c := NewStripe(provider.StaticKey("k")).WithBase(server.URL, nil)
	ctx := context.Background()
	if _, _, err := c.CreatePlanCheckout(ctx, PlanCheckoutInput{PaymentID: "pp-1", UserID: "u1", PlanName: "Starter", Interval: IntervalMonth, AmountCents: 12900, Currency: "sgd"}); err != nil {
		t.Fatal(err)
	}
	if form.Get("mode") != "payment" || form.Get("payment_method_types[0]") != "paynow" || form.Has("payment_method_types[1]") ||
		form.Get("metadata[plan_payment_id]") != "pp-1" || form.Get("line_items[0][price_data][unit_amount]") != "12900" || key != "planpay:pp-1" {
		t.Fatalf("paynow form %v key %q", form, key)
	}
	if _, _, err := c.CreateSubscription(ctx, SubscribeInput{UserID: "u1", Plan: "creator", PlanName: "Creator", Interval: IntervalYear, Credits: 18000, PriceCents: 262800, Currency: "sgd"}); err != nil {
		t.Fatal(err)
	}
	if form.Get("payment_method_types[0]") != "card" || form.Has("payment_method_types[1]") ||
		form.Get("line_items[0][price_data][recurring][interval]") != "year" || form.Get("subscription_data[metadata][plan]") != "creator" ||
		form.Get("subscription_data[metadata][credits]") != "18000" || form.Get("subscription_data[metadata][user_id]") != "u1" {
		t.Fatalf("card form %v", form)
	}
}
