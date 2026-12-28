package httpserver

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/funds"
)

type fakeFunds struct {
	asked funds.Request
	err   error
}

func (f *fakeFunds) Check(_ context.Context, r funds.Request) error {
	f.asked = r
	return f.err
}

func TestAFirstPartIsNotMadeWhenTheWholeVideoCannotBe(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	account := &fakeFunds{err: &funds.ShortError{Left: 510, Needed: 676}}
	scenes, voice := &previewOnly{}, &fakeVoiceover{}
	h.deps.Funds, h.deps.Scenes, h.deps.Voiceover = account, scenes, voice
	now := time.Now()
	h.profiles.rows[alice] = accounts.Profile{ID: alice, Role: accounts.RoleUser, SetupDoneAt: &now, EmailVerifiedAt: &now}
	h.profiles.rows[bob] = accounts.Profile{ID: bob, Role: accounts.RoleAdmin, SetupDoneAt: &now, EmailVerifiedAt: &now}
	h.rebuild()
	const first = `{"prompt":"She walks in","seconds":5,"rest_clip_seconds":10}`

	res := send(h, http.MethodPost, "/api/v1/editor/scenes", h.token(t, alice), first)
	if res.Code != http.StatusServiceUnavailable || !strings.Contains(res.Body.String(), "videos_paused") || scenes.made {
		t.Fatalf("a part was made of a video that cannot be finished: %d %s", res.Code, res.Body)
	}
	if strings.Contains(res.Body.String(), "kie") || strings.Contains(res.Body.String(), "510") {
		t.Fatalf("a customer was shown the account behind the app: %s", res.Body)
	}
	if account.asked.Need.ClipSeconds != 15 {
		t.Fatalf("only %d of 15 seconds were checked", account.asked.Need.ClipSeconds)
	}
	res = send(h, http.MethodPost, "/api/v1/editor/scenes", h.token(t, bob), first)
	if !strings.Contains(res.Body.String(), "510") || !strings.Contains(res.Body.String(), "676") {
		t.Fatalf("an admin was not told what to top up: %s", res.Body)
	}
	res = send(h, http.MethodPost, "/api/v1/voiceover", h.token(t, alice), `{"text":"hello","rest_talk_seconds":9}`)
	if res.Code != http.StatusServiceUnavailable || voice.args != nil || account.asked.Need.TalkSeconds != 9 {
		t.Fatalf("a voice was made for a video that cannot be finished: %d %+v", res.Code, account.asked)
	}
	account.err = nil
	if res := send(h, http.MethodPost, "/api/v1/editor/scenes", h.token(t, alice), first); res.Code != http.StatusAccepted || !scenes.made {
		t.Fatalf("a video that can be finished did not start: %d %s", res.Code, res.Body)
	}
}
