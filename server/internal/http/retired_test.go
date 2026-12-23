package httpserver

import (
	"net/http"
	"testing"
)

// The storyboard planner was a second way to plan shots that nothing in the
// app called. There is one planner now (package scenes and longplan).
func TestTheRetiredStoryboardRouteStaysGone(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	res := send(h, http.MethodPost, "/api/v1/storyboard", h.token(t, alice), `{"script":"A cake promo","seconds":15}`)
	if res.Code != http.StatusNotFound {
		t.Fatalf("the storyboard route answered %d; it was retired, plan shots with the one planner", res.Code)
	}
}

// These routes had no caller in the app: the chat that planned videos, the
// workflows it started, and rewriting or editing a clip from a sentence. Video
// has one path now: Cast, Script, Shots, Clips, Edit.
func TestTheRetiredRoutesStayGone(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	token := h.token(t, alice)
	id := "94000000-0000-4000-8000-000000000001"
	for _, route := range [][2]string{
		{http.MethodPost, "/api/v1/compose/rewrite"},
		{http.MethodPost, "/api/v1/compose/edit"},
		{http.MethodGet, "/api/v1/compose/edit/quote"},
		{http.MethodPost, "/api/v1/conversations"},
		{http.MethodGet, "/api/v1/conversations"},
		{http.MethodGet, "/api/v1/conversations/" + id},
		{http.MethodPatch, "/api/v1/conversations/" + id},
		{http.MethodDelete, "/api/v1/conversations/" + id},
		{http.MethodPost, "/api/v1/conversations/" + id + "/messages"},
		{http.MethodPut, "/api/v1/conversations/" + id + "/editor"},
		{http.MethodGet, "/api/v1/workflows/" + id},
		{http.MethodPost, "/api/v1/workflows/" + id + "/approve"},
		{http.MethodPost, "/api/v1/workflows/" + id + "/start"},
		{http.MethodPost, "/api/v1/workflows/" + id + "/cancel"},
	} {
		if res := send(h, route[0], route[1], token, `{}`); res.Code != http.StatusNotFound && res.Code != http.StatusMethodNotAllowed {
			t.Errorf("%s %s answered %d; it was retired", route[0], route[1], res.Code)
		}
	}
}
