package credits

import (
	"context"
	"testing"
)

// memUsage is an in-memory UsageStore for one user.
type memUsage struct {
	plan       Plan
	five, week int
	events     map[string]*UsageEvent
}

func newUsage(plan Plan) *memUsage { return &memUsage{plan: plan, events: map[string]*UsageEvent{}} }

func (u *memUsage) Plan(context.Context, string) (Plan, error) { return u.plan, nil }
func (u *memUsage) Record(_ context.Context, ev UsageEvent) error {
	u.events[ev.JobID] = &ev
	return nil
}
func (u *memUsage) Event(_ context.Context, jobID string) (UsageEvent, bool, error) {
	ev, ok := u.events[jobID]
	if !ok {
		return UsageEvent{}, false, nil
	}
	return *ev, true, nil
}
func (u *memUsage) Release(_ context.Context, jobID string, points int) error {
	ev := u.events[jobID]
	points = min(points, ev.Points)
	ev.Points -= points
	u.five, u.week = u.five-points, u.week-points
	return nil
}
func planService(plan Plan) (*Service, *memStore, *memUsage) {
	m := newMem()
	m.settings = map[string]int{SettingFreeMultiplier: 200}
	usage := newUsage(plan)
	return NewService(m).WithUsage(usage), m, usage
}

func TestFreeUsersPayDoubleAndGetTheDifferenceBackOnSettle(t *testing.T) {
	svc, m, _ := planService(PlanFree)
	ctx := context.Background()
	m.balance["u1"] = 100
	if err := svc.Reserve(ctx, "u1", "j1", 18, "video"); err != nil {
		t.Fatal(err)
	}
	if m.balance["u1"] != 64 {
		t.Fatalf("a free user should pay 36 for an 18 credit action, balance = %d", m.balance["u1"])
	}
	// The job turned out to need 10 normal credits, so 20 are kept and 16 come back.
	if err := svc.Settle(ctx, "u1", "j1", 10); err != nil {
		t.Fatal(err)
	}
	if m.balance["u1"] != 80 {
		t.Fatalf("balance = %d, want 80", m.balance["u1"])
	}
}

func TestFreeRefundReturnsEverythingThatWasTaken(t *testing.T) {
	svc, m, _ := planService(PlanFree)
	m.balance["u1"] = 100
	_ = svc.Reserve(context.Background(), "u1", "j1", 18, "video")
	if err := svc.Refund(context.Background(), "u1", "j1", "failed"); err != nil || m.balance["u1"] != 100 {
		t.Fatalf("balance = %d err=%v", m.balance["u1"], err)
	}
}

func TestPriceForMatchesWhatReserveTakes(t *testing.T) {
	ctx := context.Background()
	free, m, _ := planService(PlanFree)
	m.balance["u1"] = 1000
	quoted, err := free.PriceFor(ctx, "u1", 61)
	if err != nil {
		t.Fatal(err)
	}
	if err := free.Reserve(ctx, "u1", "j1", 61, "video"); err != nil {
		t.Fatal(err)
	}
	if taken := 1000 - m.balance["u1"]; taken != quoted || quoted != 122 {
		t.Fatalf("quoted %d, reserve took %d", quoted, taken)
	}
	studio, _, _ := planService(Plan("studio"))
	if got, _ := studio.PriceFor(ctx, "u1", 61); got != 61 {
		t.Fatalf("studio price = %d", got)
	}
}

func TestEveryPaidPlanSpendsCredits(t *testing.T) {
	for _, plan := range []Plan{"starter", "creator", "studio", "pro"} {
		svc, m, _ := planService(plan)
		m.balance["u1"] = 100
		if err := svc.Reserve(context.Background(), "u1", "j1", 7, "rewrite"); err != nil {
			t.Fatalf("%s: %v", plan, err)
		}
		if m.balance["u1"] != 93 {
			t.Fatalf("%s: balance = %d, want 93", plan, m.balance["u1"])
		}
	}
}

func TestAJobChargedUnderTheRetiredProPlanStillRefundsItsPoints(t *testing.T) {
	svc, m, usage := planService(Plan("studio"))
	m.balance["u1"] = 50
	usage.five, usage.week = 30, 30
	usage.events["old"] = &UsageEvent{JobID: "old", UserID: "u1", Points: 30}
	if err := svc.Refund(context.Background(), "u1", "old", "failed"); err != nil {
		t.Fatal(err)
	}
	if usage.five != 0 || usage.events["old"].Points != 0 || m.balance["u1"] != 50 {
		t.Fatalf("points %d left, balance %d", usage.five, m.balance["u1"])
	}
}

func TestThePricingPageIsToldWhatASecondOfVideoCosts(t *testing.T) {
	svc, m, _ := planService(PlanFree)
	m.prices["video_generate_sound_second"] = Price{Credits: 6, Enabled: true}
	info, err := svc.Info(context.Background())
	if err != nil || info.VideoSecondCredits != 6 {
		t.Fatalf("a second of video with sound costs 6, got %d (%v)", info.VideoSecondCredits, err)
	}
	m.prices["video_generate_sound_second"] = Price{Credits: 6, Enabled: false}
	if info, _ := svc.Info(context.Background()); info.VideoSecondCredits != 0 {
		t.Fatalf("a switched-off price is not shown, got %d", info.VideoSecondCredits)
	}
}
