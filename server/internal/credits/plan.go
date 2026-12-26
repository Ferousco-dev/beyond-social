package credits

import (
	"context"

	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
)

type Plan string

const (
	PlanFree Plan = "free"
)

// Paid says whether this is any paid plan.
func (p Plan) Paid() bool { return p != PlanFree && p != "" }

// Setting keys for plans, all editable by an admin.
const (
	SettingFreeMultiplier    = "free_price_multiplier_pct"
	SettingFreeSearchesDay   = "free_searches_per_day"
	SettingFreeSearchResults = "free_search_results"
	SettingStripeTax         = "stripe_tax_enabled"
)

// UsageEvent records what one charge took. Points are only on charges made
// under the retired Pro plan, which still settle or refund correctly.
type UsageEvent struct {
	JobID   string
	UserID  string
	Points  int
	Credits int
	MultPct int
	Overage bool
}

// UsageStore keeps plans and what each charge took.
type UsageStore interface {
	Plan(ctx context.Context, userID string) (Plan, error)
	// Record notes a charge made in credits.
	Record(ctx context.Context, ev UsageEvent) error
	Event(ctx context.Context, jobID string) (UsageEvent, bool, error)
	// Release gives points back from a charge, and removes them from the windows they were counted in.
	Release(ctx context.Context, jobID string, points int) error
}

// WithUsage turns on plans. Without it every user is charged credits at face value.
func (s *Service) WithUsage(u UsageStore) *Service {
	s.usage = u
	return s
}

func (s *Service) multiplierPct(ctx context.Context) int {
	if m, ok, err := s.store.Setting(ctx, SettingFreeMultiplier); err == nil && ok && m > 0 {
		return m
	}
	return 100
}

// PriceFor is what an amount priced from the table costs this user, worked
// out the way Reserve takes it: a Free member pays the free-plan percentage on
// top. Quotes shown to a person use it, so the number on the screen is the
// number taken from their balance.
func (s *Service) PriceFor(ctx context.Context, userID string, amount int) (int, error) {
	if amount <= 0 || s.usage == nil {
		return amount, nil
	}
	plan, err := s.usage.Plan(ctx, userID)
	if err != nil {
		return 0, err
	}
	if plan.Paid() {
		return amount, nil
	}
	return ceilPct(amount, s.multiplierPct(ctx)), nil
}

// PlanOf says which plan a user is on.
func (s *Service) PlanOf(ctx context.Context, userID string) (Plan, error) {
	if s.usage == nil {
		return PlanFree, nil
	}
	return s.usage.Plan(ctx, userID)
}

func ceilPct(amount, pct int) int { return (amount*pct + 99) / 100 }

func (s *Service) reserveCredits(ctx context.Context, userID, jobID string, amount int, reason string, multPct int, overage bool) error {
	if err := s.checkDailyLimit(ctx, userID, amount); err != nil {
		return err
	}
	_, _, err := s.store.Apply(ctx, Entry{
		UserID: userID, Kind: KindReserve, Amount: -amount, JobID: jobID, Key: "reserve:" + jobID, Reason: reason,
	})
	if err != nil || s.usage == nil {
		return err
	}
	return s.usage.Record(ctx, UsageEvent{JobID: jobID, UserID: userID, Credits: amount, MultPct: multPct, Overage: overage})
}

// PlanInfo is what the pricing page shows: what the Free plan allows.
type PlanInfo struct {
	FreeCredits        int `json:"free_credits"`
	FreeMultiplierPct  int `json:"free_price_multiplier_pct"`
	FreeSearchesPerDay int `json:"free_searches_per_day"`
	FreeSearchResults  int `json:"free_search_results"`
	// VideoSecondCredits is what a paid member pays for a second of video with
	// sound on the default model, or 0 when that price is switched off. The pricing page turns it
	// into "about N videos a month".
	VideoSecondCredits int `json:"video_second_credits"`
}

// Info reads the plan settings an admin controls.
func (s *Service) Info(ctx context.Context) (PlanInfo, error) {
	read := func(key string, fallback int) int {
		if v, ok, err := s.store.Setting(ctx, key); err == nil && ok {
			return v
		}
		return fallback
	}
	second, err := s.Quote(ctx, VideoAction(true, generate.DefaultEngine))
	if err != nil {
		second = 0
	}
	return PlanInfo{
		VideoSecondCredits: second,
		FreeCredits:        read(SettingSignupGrant, 0), FreeMultiplierPct: read(SettingFreeMultiplier, 100),
		FreeSearchesPerDay: read(SettingFreeSearchesDay, 3), FreeSearchResults: read(SettingFreeSearchResults, 10),
	}, nil
}

// TaxEnabled says whether Stripe should collect sales tax, an admin switch.
func (s *Service) TaxEnabled(ctx context.Context) bool {
	v, ok, err := s.store.Setting(ctx, SettingStripeTax)
	return err == nil && ok && v != 0
}
