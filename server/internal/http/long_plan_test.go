package httpserver

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
	"github.com/Ferousco-dev/beyond-social/server/internal/longplan"
)

type fakeLongPlanner struct {
	got      longplan.Input
	adjusted longplan.Adjustment
	err      error
}

func (f *fakeLongPlanner) Adjust(_ context.Context, in longplan.Adjustment) ([]longplan.Part, error) {
	f.adjusted = in
	return []longplan.Part{{Shows: "She points at the window", Says: "Look at this light.", Talk: true}}, f.err
}

func TestAHandEditIsAdjustedOnlyForSomeoneSignedIn(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	planner := &fakeLongPlanner{}
	h.deps.LongPlans = planner
	h.rebuild()
	const path, body = "/api/v1/editor/lines/adjust", `{"lines":[{"shows":"A window","says":"Look.","seconds":4,"picture":"Living room"}],"line":1,"edited":"words"}`
	if res := h.post(path, "", body); res.Code != http.StatusUnauthorized {
		t.Fatalf("signed out: %d", res.Code)
	}
	res := h.post(path, h.token(t, alice), body)
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "She points at the window") || planner.adjusted.Edited != longplan.EditedWords || planner.adjusted.Lines[0].Picture != "Living room" {
		t.Fatalf("adjust: %d %s %+v", res.Code, res.Body, planner.adjusted)
	}
	planner.err = longplan.ErrBadPlan
	if res := h.post(path, h.token(t, alice), body); res.Code != http.StatusBadGateway || strings.Contains(res.Body.String(), "model") {
		t.Fatalf("a failed adjust: %d %s", res.Code, res.Body)
	}
}

func (f *fakeLongPlanner) Plan(_ context.Context, in longplan.Input) ([]longplan.Part, error) {
	f.got = in
	if f.err != nil {
		return nil, f.err
	}
	return []longplan.Part{{Shows: "Ada at the counter", Says: "Hi, I'm Ada.", Talk: true}, {Shows: "Bread in the oven"}}, nil
}

func TestALongVideoIsPlannedWithItsTalkingParts(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	planner := &fakeLongPlanner{}
	h.deps.LongPlans = planner
	h.rebuild()
	token := h.token(t, alice)
	res := h.post("/api/v1/editor/long-plan", token, `{"setting":"A bakery","story":"Hi, I'm Ada.","seconds":[10,10],"person":"p1","pictures":["a","b"]}`)
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"talk":true`) || !strings.Contains(res.Body.String(), "Bread in the oven") {
		t.Fatalf("plan: %d %s", res.Code, res.Body)
	}
	if planner.got.UserID != alice || planner.got.Person != "p1" || len(planner.got.Pictures) != 2 {
		t.Fatalf("photos must be opened as the person signed in: %+v", planner.got)
	}
	if planner.got.Setting != "A bakery" || len(planner.got.Seconds) != 2 {
		t.Fatalf("the planner got %+v", planner.got)
	}
}

func TestATourPlanCarriesWhatEachPartOfTheFootageShows(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	planner := &fakeLongPlanner{}
	h.deps.LongPlans = planner
	h.rebuild()
	res := h.post("/api/v1/editor/long-plan", h.token(t, alice), `{"story":"Come and see.","seconds":[10,10],"tour":true,"rooms":["Hallway","Kitchen"]}`)
	if res.Code != http.StatusOK {
		t.Fatalf("plan: %d %s", res.Code, res.Body)
	}
	if !planner.got.Tour || len(planner.got.Rooms) != 2 || planner.got.Rooms[1] != "Kitchen" {
		t.Fatalf("the planner got %+v", planner.got)
	}
}

func TestALongPlanTheModelGetsWrongTellsTheBrowserToCutItItself(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.LongPlans = &fakeLongPlanner{err: longplan.ErrBadPlan}
	h.rebuild()
	res := h.post("/api/v1/editor/long-plan", h.token(t, alice), `{"story":"x","seconds":[10]}`)
	if res.Code != http.StatusBadGateway || !strings.Contains(res.Body.String(), "provider_unavailable") {
		t.Fatalf("got %d %s", res.Code, res.Body)
	}
}

type fakeTalkingScenes struct {
	got kietools.TalkingScene
	err error
}

func (f *fakeTalkingScenes) Submit(_ context.Context, _ string, in kietools.TalkingScene, _ string) (jobs.Job, bool, error) {
	f.got = in
	if f.err != nil {
		return jobs.Job{}, false, f.err
	}
	return jobs.Job{ID: "11111111-1111-4111-8111-111111111111", Type: kietools.JobTalk, Status: jobs.StatusQueued}, true, nil
}

func TestATalkingPartStartsFromItsFinishedVoice(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	scenes := &fakeTalkingScenes{}
	h.deps.TalkingScenes = scenes
	h.rebuild()
	res := h.post("/api/v1/editor/talking-scenes", h.token(t, alice), `{"voice_job_id":"v1","look":"Ada","aspect_ratio":"9:16","prompt":"Ada greets the viewer"}`)
	if res.Code != http.StatusAccepted || scenes.got.VoiceJobID != "v1" || scenes.got.Look != "Ada" {
		t.Fatalf("got %d %s, submitted %+v", res.Code, res.Body, scenes.got)
	}
}

func TestATalkingPartWhoseVoiceIsNotReadyWaits(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.TalkingScenes = &fakeTalkingScenes{err: kietools.ErrVoiceNotReady}
	h.rebuild()
	res := h.post("/api/v1/editor/talking-scenes", h.token(t, alice), `{"voice_job_id":"v1","look":"Ada","aspect_ratio":"9:16","prompt":"x"}`)
	if res.Code != http.StatusConflict || !strings.Contains(res.Body.String(), "not_ready") {
		t.Fatalf("got %d %s", res.Code, res.Body)
	}
}
