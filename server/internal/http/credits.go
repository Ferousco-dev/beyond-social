package httpserver

import (
	"context"
	"net/http"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
)

// CreditReader is the user-facing side of the credit system.
type CreditReader interface {
	Balance(ctx context.Context, userID string) (int, error)
}

type CreditQuoter interface {
	Quote(ctx context.Context, action string) (int, error)
}

// userPricer works out what a table price costs one user, the way charging
// does (a Free member pays the free-plan percentage). The credit service
// implements it.
type userPricer interface {
	PriceFor(ctx context.Context, userID string, amount int) (int, error)
}

// priceFor turns a quote from the price table into what this user will be
// charged, so the credits shown before a click are the credits taken after it.
func (a *App) priceFor(ctx context.Context, userID string, amount int) (int, error) {
	if p, ok := a.deps.Prices.(userPricer); ok {
		return p.PriceFor(ctx, userID, amount)
	}
	return amount, nil
}

// CreditAdmin is the admin-facing side of the credit system.
type CreditAdmin interface {
	Prices(ctx context.Context) ([]credits.PriceRow, error)
	UpdatePrice(ctx context.Context, action string, patch credits.PricePatch, actor string) (credits.PriceRow, error)
	Settings(ctx context.Context) ([]credits.Setting, error)
	SetSetting(ctx context.Context, key string, value int, actor string) error
	FindUsers(ctx context.Context, query string, segment credits.Segment, limit, offset int) ([]credits.UserCredits, error)
	SegmentCounts(ctx context.Context) (credits.SegmentCounts, error)
	Ledger(ctx context.Context, userID string, limit, offset int) ([]credits.LedgerRow, error)
	Usage(ctx context.Context, days int) (credits.UsageReport, error)
}

// CreditLedger adjusts balances; the credits service implements it.
type CreditLedger interface {
	Adjust(ctx context.Context, userID string, amount int, key, reason, actor string) (int, error)
}

// balance is zero when credits are not wired in, so tests and a stripped
// deployment still answer.
func (a *App) balance(ctx context.Context, userID string) (int, error) {
	if a.deps.Credits == nil {
		return 0, nil
	}
	return a.deps.Credits.Balance(ctx, userID)
}

func (a *App) myCredits(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	if _, err := a.deps.Accounts.Active(r.Context(), identity.UserID, identity.Email, identity.Name); err != nil {
		a.accountError(w, r, err)
		return
	}
	balance, err := a.balance(r.Context(), identity.UserID)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	history := []credits.LedgerRow{}
	if a.deps.CreditAdmin != nil {
		if history, err = a.deps.CreditAdmin.Ledger(r.Context(), identity.UserID, 25, 0); err != nil {
			writeInternal(w, r, err)
			return
		}
	}
	writeData(w, http.StatusOK, map[string]any{"balance": balance, "history": history, "asOf": time.Now().UTC()})
}

// pricedAction is one line of the price list a person sees: what an action
// costs them, never what it costs us.
type pricedAction struct {
	Action  string `json:"action"`
	Unit    string `json:"unit"`
	Credits int    `json:"credits"`
}

// listMyPrices is the price list in Settings: every action that can be used
// today and the credits it takes from this person, at their plan's rate.
func (a *App) listMyPrices(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	if a.deps.CreditAdmin == nil {
		writeError(w, http.StatusNotFound, "not_found", "prices cannot be shown right now; try again in a moment")
		return
	}
	rows, err := a.deps.CreditAdmin.Prices(r.Context())
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	list := make([]pricedAction, 0, len(rows))
	inUse := a.enginesInUse(r.Context())
	for _, row := range rows {
		if !row.Enabled || (isEngineAction(row.Action) && !inUse[row.Action]) {
			continue
		}
		mine, err := a.priceFor(r.Context(), identity.UserID, row.Credits)
		if err != nil {
			writeInternal(w, r, err)
			return
		}
		list = append(list, pricedAction{Action: row.Action, Unit: row.Unit, Credits: mine})
	}
	writeData(w, http.StatusOK, list)
}

// enginesInUse are the priced actions of the models new clips may be made
// with now, so a person sees only the prices that can apply to them.
func (a *App) enginesInUse(ctx context.Context) map[string]bool {
	out := map[string]bool{}
	if a.deps.EmailSettings == nil {
		return out
	}
	engines := []string{VideoEngine(a.deps.EmailSettings)(ctx)}
	if engines[0] == generate.EngineAuto {
		engines = a.savedAutoEngines(ctx)
	}
	for _, engine := range engines {
		if action := credits.EngineAction(engine); action != "" {
			out[action] = true
		}
	}
	return out
}

func isEngineAction(action string) bool {
	for _, engine := range generate.Engines {
		if credits.EngineAction(engine) == action && action != "" {
			return true
		}
	}
	return false
}
