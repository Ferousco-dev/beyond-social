package httpserver

import (
	"context"
	"net/http"
	"strings"
	"testing"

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

	if res := h.get("/api/v1/week-plan", token); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"data":null`) {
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
