package httpserver

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/secrets"
)

type fakeCreditAdmin struct {
	patched string
	rows    []credits.PriceRow
}

func (f *fakeCreditAdmin) Prices(context.Context) ([]credits.PriceRow, error) {
	if f.rows != nil {
		return f.rows, nil
	}
	return []credits.PriceRow{{Action: "discovery_search", Credits: 5, Enabled: true}}, nil
}
func (f *fakeCreditAdmin) UpdatePrice(_ context.Context, action string, _ credits.PricePatch, _ string) (credits.PriceRow, error) {
	if action != "discovery_search" {
		return credits.PriceRow{}, credits.ErrUnavailable
	}
	f.patched = action
	return credits.PriceRow{Action: action, Credits: 9}, nil
}
func (f *fakeCreditAdmin) Settings(context.Context) ([]credits.Setting, error) { return nil, nil }
func (f *fakeCreditAdmin) SetSetting(_ context.Context, key string, _ int, _ string) error {
	if key != "signup_grant" {
		return credits.ErrInvalid
	}
	return nil
}
func (f *fakeCreditAdmin) SegmentCounts(context.Context) (credits.SegmentCounts, error) {
	return credits.SegmentCounts{Total: 3, New: 1}, nil
}
func (f *fakeCreditAdmin) FindUsers(context.Context, string, credits.Segment, int, int) ([]credits.UserCredits, error) {
	return []credits.UserCredits{{ID: alice, Email: "a@x.co", Balance: 7}}, nil
}
func (f *fakeCreditAdmin) Ledger(context.Context, string, int, int) ([]credits.LedgerRow, error) {
	return []credits.LedgerRow{{Kind: credits.KindGrant, Amount: 25}}, nil
}
func (f *fakeCreditAdmin) Usage(context.Context, int) (credits.UsageReport, error) {
	return credits.UsageReport{}, nil
}

// fakeLedger applies each idempotency key once, as the real ledger does.
type fakeLedger struct {
	mu      sync.Mutex
	applied map[string]bool
	balance int
}

func (f *fakeLedger) Adjust(_ context.Context, _ string, amount int, key, reason, _ string) (int, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if amount < -10 {
		return 0, credits.ErrInsufficient
	}
	if reason == "" {
		return 0, errors.New("reason required")
	}
	if f.applied == nil {
		f.applied, f.balance = map[string]bool{}, 10
	}
	if !f.applied[key] {
		f.applied[key] = true
		f.balance += amount
	}
	return f.balance, nil
}

type fakeBalance struct{}

func (fakeBalance) Balance(context.Context, string) (int, error) { return 42, nil }

type fakeProbe struct{}

func (fakeProbe) Verify(_ context.Context, _, value string) error {
	if value == "bad" {
		return errors.New("the provider rejected this key")
	}
	return nil
}

type fakeVault struct{ set string }

func (v *fakeVault) Statuses(context.Context) ([]secrets.Status, error) { return nil, nil }
func (v *fakeVault) Set(_ context.Context, _, value, _ string) error    { v.set = value; return nil }
func (v *fakeVault) Clear(context.Context, string) error                { return nil }
func (v *fakeVault) Writable() bool                                     { return true }

func send(h *harness, method, path, token, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	h.handler.ServeHTTP(w, req)
	return w
}

func TestAdminCreditsAndMyBalance(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	admin := &fakeCreditAdmin{}
	vault := &fakeVault{}
	h.deps.CreditAdmin, h.deps.CreditLedger, h.deps.Credits = admin, &fakeLedger{}, fakeBalance{}
	h.deps.Vault, h.deps.Probe = vault, fakeProbe{}
	h.rebuild()
	h.profiles.rows[bob] = accounts.Profile{ID: bob, Role: accounts.RoleAdmin}
	user, adm := h.token(t, alice), h.token(t, bob)

	if res := send(h, http.MethodGet, "/api/v1/admin/credits/prices", user, ""); res.Code != http.StatusNotFound {
		t.Fatalf("a normal user must not reach admin credits: %d", res.Code)
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/credits/prices/discovery_search", adm, `{"margin":2}`); res.Code != http.StatusOK || admin.patched == "" {
		t.Fatalf("price update: %d %s", res.Code, res.Body)
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/credits/prices/nope", adm, `{}`); res.Code != http.StatusNotFound {
		t.Fatalf("unknown price: %d", res.Code)
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/credits/settings/bogus", adm, `{"value":1}`); res.Code != http.StatusBadRequest {
		t.Fatalf("unknown setting: %d", res.Code)
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/credits/prices/discovery_search", adm, `{"surprise":1}`); res.Code != http.StatusBadRequest {
		t.Fatalf("unknown field must be refused: %d", res.Code)
	}

	adjust := "/api/v1/admin/users/" + alice + "/credits"
	click := func(key, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, adjust, strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+adm)
		req.Header.Set("Content-Type", "application/json")
		if key != "" {
			req.Header.Set("Idempotency-Key", key)
		}
		w := httptest.NewRecorder()
		h.handler.ServeHTTP(w, req)
		return w
	}
	once := "11111111-1111-4111-8111-111111111111"
	if res := click(once, `{"amount":5,"reason":"goodwill"}`); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"balance":15`) {
		t.Fatalf("adjust: %d %s", res.Code, res.Body)
	}
	if res := click(once, `{"amount":5,"reason":"goodwill"}`); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"balance":15`) {
		t.Fatalf("a double click must add the credits once: %d %s", res.Code, res.Body)
	}
	if res := click("", `{"amount":5,"reason":"goodwill"}`); res.Code != http.StatusBadRequest {
		t.Fatalf("a change without a key cannot be told apart from a double click: %d", res.Code)
	}
	if res := click("22222222-2222-4222-8222-222222222222", `{"amount":1000001,"reason":"typo"}`); res.Code != http.StatusBadRequest {
		t.Fatalf("a huge amount, likely a typo, must be refused: %d", res.Code)
	}
	if res := click("33333333-3333-4333-8333-333333333333", `{"amount":-50,"reason":"clawback"}`); res.Code != http.StatusConflict {
		t.Fatalf("overdraw: %d", res.Code)
	}
	if res := click("44444444-4444-4444-8444-444444444444", `{"amount":5}`); res.Code != http.StatusBadRequest {
		t.Fatalf("missing reason: %d", res.Code)
	}

	res := send(h, http.MethodGet, "/api/v1/credits", user, "")
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"balance":42`) || !strings.Contains(res.Body.String(), `"grant"`) {
		t.Fatalf("my credits: %d %s", res.Code, res.Body)
	}

	if res := send(h, http.MethodPut, "/api/v1/admin/providers/kie", adm, `{"value":"bad"}`); res.Code != http.StatusUnprocessableEntity || vault.set != "" {
		t.Fatalf("a rejected key must not be stored: %d set=%q", res.Code, vault.set)
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/providers/kie", adm, `{"value":"good"}`); res.Code != http.StatusNoContent || vault.set != "good" {
		t.Fatalf("good key: %d set=%q", res.Code, vault.set)
	}
}

func TestAPersonSeesWhatEachActionCostsThemButNeverOurCost(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.CreditAdmin = &fakeCreditAdmin{rows: []credits.PriceRow{
		{Action: "editor_watch", Unit: "video", CostUSD: 0.01, Credits: 5, Enabled: true},
		{Action: "autofill", Unit: "message", CostUSD: 0.003, Credits: 1, Enabled: true},
		{Action: "retired_thing", Unit: "message", CostUSD: 1, Credits: 9, Enabled: false},
	}}
	h.rebuild()
	res := send(h, http.MethodGet, "/api/v1/credits/prices", h.token(t, alice), "")
	if res.Code != http.StatusOK {
		t.Fatalf("status %d %s", res.Code, res.Body)
	}
	body := res.Body.String()
	if !strings.Contains(body, `"action":"editor_watch"`) || !strings.Contains(body, `"action":"autofill"`) {
		t.Fatalf("missing an action: %s", body)
	}
	if strings.Contains(body, "retired_thing") || strings.Contains(body, "cost") || strings.Contains(body, "margin") {
		t.Fatalf("showed a disabled action or our own cost: %s", body)
	}
	if res := send(h, http.MethodGet, "/api/v1/credits/prices", "", ""); res.Code != http.StatusUnauthorized {
		t.Fatalf("signed out got %d", res.Code)
	}
}
