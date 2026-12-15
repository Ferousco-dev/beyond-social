package httpserver

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
)

const musicJob = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b"

func TestMusicIsCheckedBeforeAnythingIsCharged(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	fake := &fakeVoiceover{}
	h.deps.Voiceover = fake
	h.rebuild()
	a := h.token(t, alice)

	if res := send(h, http.MethodPost, "/api/v1/editor/music", "", `{"style":"calm piano","seconds":30}`); res.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous: %d", res.Code)
	}
	for _, bad := range []string{`{"style":"  ","seconds":30}`, `{"style":"calm","seconds":5}`, `{"style":"calm","seconds":400}`} {
		if res := send(h, http.MethodPost, "/api/v1/editor/music", a, bad); res.Code != http.StatusBadRequest || fake.args != nil {
			t.Fatalf("%s was queued: %d", bad, res.Code)
		}
	}
	res := send(h, http.MethodPost, "/api/v1/editor/music", a, `{"style":" upbeat, happy ","seconds":42}`)
	if res.Code != http.StatusAccepted || fake.args["style"] != "upbeat, happy" || fake.args["seconds"] != float64(42) {
		t.Fatalf("music: %d %s %v", res.Code, res.Body, fake.args)
	}
}

func TestEachMusicTrackIsKeptAsItsOwnFileOnlyByItsOwner(t *testing.T) {
	repo := &fakeRepo{rows: []jobs.Job{
		{ID: musicJob, UserID: alice, Type: kietools.JobMusic, Status: jobs.StatusCompleted, Result: map[string]any{
			"audio_url": "https://cdn/1.mp3", "audio_urls": []any{"https://cdn/1.mp3", "https://cdn/2.mp3"},
		}},
	}}
	h := newHarness(t, repo, fakePinger{})
	h.deps.Media = fakeMedia{}
	h.rebuild()
	a := h.token(t, alice)
	adopt := func(token, track string) (int, string) {
		res := send(h, http.MethodPost, "/api/v1/editor/music/"+musicJob+"/adopt?track="+track, token, "")
		var out struct {
			Data struct {
				ID string `json:"id"`
			} `json:"data"`
		}
		_ = json.Unmarshal(res.Body.Bytes(), &out)
		return res.Code, out.Data.ID
	}
	code0, first := adopt(a, "0")
	code1, second := adopt(a, "1")
	if code0 != http.StatusOK || code1 != http.StatusOK || first == "" || first == second {
		t.Fatalf("tracks: %d %q %d %q", code0, first, code1, second)
	}
	if _, again := adopt(a, "1"); again != second {
		t.Fatalf("keeping a track twice made a new file: %q %q", second, again)
	}
	if code, _ := adopt(a, "2"); code != http.StatusNotFound {
		t.Fatalf("a track that was never made: %d", code)
	}
	if code, _ := adopt(h.token(t, bob), "0"); code != http.StatusNotFound {
		t.Fatalf("a stranger kept someone's music: %d", code)
	}
}
