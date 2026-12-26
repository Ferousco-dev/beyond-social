package httpserver

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
)

const carol = "3d9a7c15-6b2e-4f8d-a1c4-7e5f9b0d2a68"

// Every route that starts a paid generation, so a new one is added here too.
var makingRoutes = []string{
	"/api/v1/jobs/video-transform", "/api/v1/editor/scenes", "/api/v1/voiceover", "/api/v1/editor/music",
	"/api/v1/videos/live-avatar", "/api/v1/videos/conversation",
}

func TestNothingIsMadeBeforeSetupIsDoneAndTheEmailIsProven(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	now := time.Now()
	h.profiles.rows[alice] = accounts.Profile{ID: alice, EmailVerifiedAt: &now}
	h.profiles.rows[bob] = accounts.Profile{ID: bob, SetupDoneAt: &now}
	h.profiles.rows[carol] = accounts.Profile{ID: carol, Role: accounts.RoleAdmin, EmailVerifiedAt: &now}
	if res := h.get("/api/v1/me", h.token(t, carol)); !strings.Contains(res.Body.String(), `"setup_done":false`) {
		t.Errorf("an admin who has not set up is told they have: %s", res.Body)
	}
	for _, path := range makingRoutes {
		if res := h.post(path, h.token(t, alice), `{}`); res.Code != http.StatusForbidden || !strings.Contains(res.Body.String(), "setup_unfinished") {
			t.Errorf("%s without setup: %d %s", path, res.Code, res.Body)
		}
		if res := h.post(path, h.token(t, carol), `{}`); res.Code != http.StatusForbidden || !strings.Contains(res.Body.String(), "setup_unfinished") {
			t.Errorf("%s by an admin without setup: %d %s", path, res.Code, res.Body)
		}
		if res := h.post(path, h.token(t, bob), `{}`); res.Code != http.StatusForbidden || !strings.Contains(res.Body.String(), "email_unverified") {
			t.Errorf("%s without a proven email: %d %s", path, res.Code, res.Body)
		}
	}
	if res := h.get("/api/v1/me", h.token(t, bob)); !strings.Contains(res.Body.String(), `"email_verified":false`) || !strings.Contains(res.Body.String(), `"setup_done":true`) {
		t.Errorf("me does not say what is left: %s", res.Body)
	}
}
