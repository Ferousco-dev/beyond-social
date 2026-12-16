package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
	"github.com/Ferousco-dev/beyond-social/server/internal/weekplan"
)

type fakeWeek struct {
	plan  *weekplan.Plan
	asked int
	err   error
}

func (f *fakeWeek) Current(context.Context, string) (weekplan.Plan, bool, error) {
	if f.plan == nil {
		return weekplan.Plan{}, false, nil
	}
	return *f.plan, true, nil
}

func (f *fakeWeek) Make(context.Context, string, string) (weekplan.Plan, bool, error) {
	if f.plan != nil {
		return *f.plan, false, nil
	}
	f.asked++
	if f.err != nil {
		return weekplan.Plan{}, true, f.err
	}
	f.plan = &weekplan.Plan{Week: "2026-W49", Ideas: []weekplan.Idea{{Title: "Morning bake", Idea: "Show the first loaf", Why: "x", Day: "Monday"}}}
	return *f.plan, true, nil
}

func TestPlanningTheWeekIsChargedOnceAWeek(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	week, biller := &fakeWeek{}, &fakeBiller{}
	h.deps.WeekPlans, h.deps.WeekPlanBiller = week, biller
	h.rebuild()
	token := h.token(t, alice)

	if res := h.get("/api/v1/week-plan", token); res.Code != http.StatusOK || strings.Contains(res.Body.String(), "Morning bake") {
		t.Fatalf("no plan yet: %d %s", res.Code, res.Body)
	}
	if res := h.post("/api/v1/week-plan", token, `{}`); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "Morning bake") {
		t.Fatalf("plan: %d %s", res.Code, res.Body)
	}
	if res := h.post("/api/v1/week-plan", token, `{}`); res.Code != http.StatusOK || week.asked != 1 {
		t.Fatalf("asking again returns the plan without writing it again: asked %d", week.asked)
	}
	if len(biller.closed) != 2 || !biller.closed[0] || biller.closed[1] {
		t.Fatalf("the first ask is charged, the second refunded: %v", biller.closed)
	}
}

func TestALockedWeekIsRefundedAndSaysWhy(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	week, biller := &fakeWeek{err: weekplan.ErrLocked}, &fakeBiller{}
	h.deps.WeekPlans, h.deps.WeekPlanBiller = week, biller
	h.rebuild()
	res := h.post("/api/v1/week-plan", h.token(t, alice), `{}`)
	if res.Code != http.StatusConflict || !strings.Contains(res.Body.String(), "week_plan_locked") {
		t.Fatalf("locked: %d %s", res.Code, res.Body)
	}
	if len(biller.closed) != 1 || biller.closed[0] {
		t.Fatalf("a locked week is never charged: %v", biller.closed)
	}
}

func TestAWeekThatCannotBePlannedIsRefunded(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	biller := &fakeBiller{}
	h.deps.WeekPlans, h.deps.WeekPlanBiller = &fakeWeek{err: weekplan.ErrUnavailable}, biller
	h.rebuild()
	res := h.post("/api/v1/week-plan", h.token(t, alice), `{}`)
	if res.Code != http.StatusBadGateway || len(biller.closed) != 1 || biller.closed[0] {
		t.Fatalf("status %d closed %v", res.Code, biller.closed)
	}
}

func TestAWeekThatCannotBePlannedTellsTheAdminWhy(t *testing.T) {
	store := newCrashStore()
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	cause := fmt.Errorf("%w: gemini: 400 schema field not supported", weekplan.ErrUnavailable)
	h.deps.WeekPlans, h.deps.WeekPlanBiller = &fakeWeek{err: cause}, &fakeBiller{}
	h.deps.Alerts = alerts.NewService(store, nil)
	h.rebuild()

	res := h.post("/api/v1/week-plan", h.token(t, alice), `{}`)
	if res.Code != http.StatusBadGateway || strings.Contains(res.Body.String(), "gemini") {
		t.Fatalf("the person gets the plain message only: %d %s", res.Code, res.Body)
	}
	store.wait(t)
	got := store.alerts()[0]
	if got.Kind != alerts.KindServerError || !strings.Contains(got.Message, "schema field not supported") || got.UserID != alice {
		t.Fatalf("alert %+v: want the real cause in the admin alerts", got)
	}
}
