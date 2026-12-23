package httpserver

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/social"
)

type fakeSocial struct {
	completed []string
	failWith  error
}

func (f *fakeSocial) List(context.Context, string) ([]social.Status, error) {
	return []social.Status{{Platform: social.YouTube, Label: "YouTube", Available: true}}, nil
}
func (f *fakeSocial) Begin(_ context.Context, _ string, p social.Platform) (string, error) {
	if p != social.YouTube {
		return "", social.ErrNotConfigured
	}
	return "https://accounts.example/auth?state=abc", nil
}
func (f *fakeSocial) Complete(_ context.Context, user string, p social.Platform, code, state string) error {
	if user != alice {
		return social.ErrBadState // only alice started a sign-in
	}
	f.completed = append(f.completed, user+"|"+string(p)+"|"+code+"|"+state)
	return f.failWith
}
func (f *fakeSocial) Disconnect(_ context.Context, user string, p social.Platform) error {
	if user != alice {
		return social.ErrNotConnected
	}
	return nil
}

func TestSocialEndpoints(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	fake := &fakeSocial{}
	h.deps.Social, h.deps.AppURL = fake, "https://app.example"
	h.rebuild()
	a, b := h.token(t, alice), h.token(t, bob)

	if res := send(h, http.MethodGet, "/api/v1/social", a, ""); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "YouTube") {
		t.Fatalf("list: %d %s", res.Code, res.Body)
	}
	if res := send(h, http.MethodGet, "/api/v1/social", "", ""); res.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous list: %d", res.Code)
	}
	if res := send(h, http.MethodPost, "/api/v1/social/youtube/connect", a, ""); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "accounts.example") {
		t.Fatalf("connect: %d %s", res.Code, res.Body)
	}
	if res := send(h, http.MethodPost, "/api/v1/social/tiktok/connect", a, ""); res.Code != http.StatusConflict {
		t.Fatalf("not set up: %d", res.Code)
	}
	if res := send(h, http.MethodPost, "/api/v1/social/myspace/connect", a, ""); res.Code != http.StatusNotFound {
		t.Fatalf("unknown platform: %d", res.Code)
	}
	if res := send(h, http.MethodDelete, "/api/v1/social/youtube", a, ""); res.Code != http.StatusNoContent {
		t.Fatalf("disconnect: %d", res.Code)
	}
	if res := send(h, http.MethodDelete, "/api/v1/social/youtube", b, ""); res.Code != http.StatusNotFound {
		t.Fatalf("disconnecting someone else's: %d", res.Code)
	}
}

func browserGet(h *harness, path string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	h.handler.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
	return w
}

func TestTheCallbackFinishesNothingAndHandsTheAnswerToASignedInPage(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	fake := &fakeSocial{}
	h.deps.Social, h.deps.AppURL = fake, "https://app.example"
	h.rebuild()

	res := browserGet(h, "/api/v1/social/callback/youtube?code=c1&state=s1")
	if res.Code != http.StatusFound || res.Header().Get("Location") != "https://app.example/dashboard/settings/connections/finish?code=c1&platform=youtube&state=s1" {
		t.Fatalf("handed on: %d %q", res.Code, res.Header().Get("Location"))
	}
	if len(fake.completed) != 0 {
		t.Fatalf("the callback has no session, so it must not finish a sign-in: %v", fake.completed)
	}
	for path, want := range map[string]string{
		"/api/v1/social/callback/youtube?error=access_denied&state=s1": "status=denied",
		"/api/v1/social/callback/youtube":                              "status=failed",
		"/api/v1/social/callback/youtube?code=c1":                      "status=failed",
	} {
		if res := browserGet(h, path); res.Code != http.StatusFound || !strings.Contains(res.Header().Get("Location"), want) {
			t.Errorf("%s => %d %q, want %s", path, res.Code, res.Header().Get("Location"), want)
		}
	}
}

func TestOnlyThePersonWhoStartedASignInCanFinishIt(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	fake := &fakeSocial{}
	h.deps.Social = fake
	h.rebuild()
	a, b := h.token(t, alice), h.token(t, bob)
	body := `{"code":"c1","state":"s1"}`

	if res := send(h, http.MethodPost, "/api/v1/social/youtube/complete", "", body); res.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous: %d", res.Code)
	}
	if res := send(h, http.MethodPost, "/api/v1/social/youtube/complete", b, body); res.Code != http.StatusBadRequest {
		t.Fatalf("someone else finishing alice's sign-in: %d %s", res.Code, res.Body)
	}
	if res := send(h, http.MethodPost, "/api/v1/social/youtube/complete", a, `{"code":"","state":"s1"}`); res.Code != http.StatusBadRequest {
		t.Fatalf("no code: %d", res.Code)
	}
	if res := send(h, http.MethodPost, "/api/v1/social/youtube/complete", a, body); res.Code != http.StatusNoContent {
		t.Fatalf("alice: %d %s", res.Code, res.Body)
	}
	if len(fake.completed) != 1 || fake.completed[0] != alice+"|youtube|c1|s1" {
		t.Fatalf("completed = %v", fake.completed)
	}
	fake.failWith = errors.New("provider said no: secret detail")
	res := send(h, http.MethodPost, "/api/v1/social/youtube/complete", a, body)
	if res.Code != http.StatusBadGateway || strings.Contains(res.Body.String(), "secret detail") {
		t.Fatalf("a provider failure must be masked: %d %s", res.Code, res.Body)
	}
}
