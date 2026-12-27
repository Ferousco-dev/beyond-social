package httpserver

import (
	"context"
	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/longvideo"
)

type fakeLongVideos struct {
	got   longvideo.Video
	key   string
	err   error
	saved map[string]longvideo.Video
}

func (f *fakeLongVideos) Create(_ context.Context, v longvideo.Video, key string) (longvideo.Video, bool, error) {
	f.got, f.key = v, key
	if f.err != nil {
		return longvideo.Video{}, false, f.err
	}
	v.ID, v.State = "20000000-0000-4000-8000-000000000002", longvideo.StateRunning
	v.Parts[0].JobID, v.Parts[0].Key = "secret-job", "secret-key"
	f.saved[v.ID] = v
	return v, true, nil
}

func (f *fakeLongVideos) Recent(_ context.Context, userID string) ([]longvideo.Video, error) {
	var mine []longvideo.Video
	for _, v := range f.saved {
		if v.UserID == userID {
			mine = append(mine, v)
		}
	}
	return mine, nil
}

func (f *fakeLongVideos) Get(_ context.Context, userID, id string) (longvideo.Video, error) {
	v, ok := f.saved[id]
	if !ok || v.UserID != userID {
		return longvideo.Video{}, longvideo.ErrNotFound
	}
	return v, nil
}

const longVideoBody = `{"project_id":"30000000-0000-4000-8000-000000000003","aspect_ratio":"9:16","notify_email":true,
	"parts":[{"prompt":"Kitchen","seconds":5,"image_media_id":"40000000-0000-4000-8000-000000000004"}]}`

func longVideoHarness(t *testing.T, err error) (*harness, *fakeLongVideos) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	fake := &fakeLongVideos{err: err, saved: map[string]longvideo.Video{}}
	h.deps.LongVideos, h.deps.Media = fake, fakeMedia{}
	h.rebuild()
	return h, fake
}

func TestALongVideoStartsOnTheServerAndShowsOnlyItsProgress(t *testing.T) {
	h, fake := longVideoHarness(t, nil)
	token := h.token(t, alice)
	res := h.post("/api/v1/editor/long-videos", token, longVideoBody, "Idempotency-Key", "k-1")
	if res.Code != http.StatusAccepted || fake.got.UserID != alice || fake.key != "k-1" || !fake.got.NotifyEmail {
		t.Fatalf("start: %d %s, got %+v key %q", res.Code, res.Body, fake.got, fake.key)
	}
	if strings.Contains(res.Body.String(), "secret") {
		t.Fatalf("the browser saw a job or key: %s", res.Body)
	}
	read := h.get("/api/v1/editor/long-videos/20000000-0000-4000-8000-000000000002", token)
	if read.Code != http.StatusOK || !strings.Contains(read.Body.String(), `"progress":0`) {
		t.Fatalf("read: %d %s", read.Code, read.Body)
	}
	if other := h.get("/api/v1/editor/long-videos/20000000-0000-4000-8000-000000000002", h.token(t, bob)); other.Code != http.StatusNotFound {
		t.Fatalf("a stranger read it: %d", other.Code)
	}
	list := h.get("/api/v1/editor/long-videos", token)
	if list.Code != http.StatusOK || !strings.Contains(list.Body.String(), `"project_id":"30000000-0000-4000-8000-000000000003"`) || strings.Contains(list.Body.String(), "secret") {
		t.Fatalf("list: %d %s", list.Code, list.Body)
	}
	if theirs := h.get("/api/v1/editor/long-videos", h.token(t, bob)); !strings.Contains(theirs.Body.String(), `"data":[]`) {
		t.Fatalf("a stranger's list showed it: %s", theirs.Body)
	}
}

func TestALongVideoCannotUseSomeoneElsesFiles(t *testing.T) {
	h, fake := longVideoHarness(t, nil)
	res := h.post("/api/v1/editor/long-videos", h.token(t, bob), longVideoBody)
	if res.Code != http.StatusBadRequest || fake.got.UserID != "" {
		t.Fatalf("got %d %s; the service was called: %v", res.Code, res.Body, fake.got.UserID != "")
	}
}

func TestNobodyCanFollowSomeoneElsesReferenceVideo(t *testing.T) {
	const part = `"prompt":"Hall","seconds":5,"on_screen":"person","reference_start":2,"reference_media_id":"40000000-0000-4000-8000-000000000004"`
	h, fake := longVideoHarness(t, nil)
	if res := h.post("/api/v1/editor/long-videos", h.token(t, bob), `{"project_id":"30000000-0000-4000-8000-000000000003","parts":[{`+part+`}]}`); res.Code != http.StatusBadRequest || fake.got.UserID != "" {
		t.Fatalf("a stranger's video was taken: %d %s", res.Code, res.Body)
	}
	if res := h.post("/api/v1/editor/long-videos", h.token(t, alice), `{"project_id":"30000000-0000-4000-8000-000000000003","parts":[{`+part+`}]}`); res.Code != http.StatusAccepted || fake.got.Parts[0].ReferenceStart != 2 {
		t.Fatalf("their own video was refused: %d %s", res.Code, res.Body)
	}
}

func TestALongVideoWithoutCreditsSaysSoPlainly(t *testing.T) {
	h, _ := longVideoHarness(t, credits.ErrInsufficient)
	res := h.post("/api/v1/editor/long-videos", h.token(t, alice), longVideoBody)
	if res.Code != http.StatusPaymentRequired {
		t.Fatalf("got %d %s", res.Code, res.Body)
	}
}

func TestALongVideoCannotUseAFaceNobodyGavePermissionFor(t *testing.T) {
	const face = "40000000-0000-4000-8000-000000000004"
	const body = `{"project_id":"30000000-0000-4000-8000-000000000003","parts":[{"prompt":"Kitchen","seconds":5,"person_media_id":"` + face + `"}]}`
	h, fake := longVideoHarness(t, nil)
	saved := &fakeAssetLibrary{assets: map[string]assetlib.Asset{"a": {ID: "a", UserID: alice, Kind: assetlib.KindFace, MediaID: face}}}
	h.deps.AssetLibrary = saved
	h.rebuild()
	token := h.token(t, alice)
	if res := h.post("/api/v1/editor/long-videos", token, body); res.Code != http.StatusBadRequest || !strings.Contains(res.Body.String(), "consent_needed") || fake.got.UserID != "" {
		t.Fatalf("a face with no permission went into a video: %d %s", res.Code, res.Body)
	}
	now := time.Now()
	asset := saved.assets["a"]
	asset.ConsentAt = &now
	saved.assets["a"] = asset
	if res := h.post("/api/v1/editor/long-videos", token, body); res.Code != http.StatusAccepted {
		t.Fatalf("a face with permission was refused: %d %s", res.Code, res.Body)
	}
}

func TestTheEditorIsToldWhichClipsAreGettingThePersonsOwnVoice(t *testing.T) {
	h, fake := longVideoHarness(t, nil)
	var askedFor string
	var asked []string
	h.deps.VoiceStates = func(_ context.Context, userID string, jobIDs []string) (map[string]string, error) {
		askedFor, asked = userID, jobIDs
		return map[string]string{"secret-job": "cloning"}, nil
	}
	h.rebuild()
	token := h.token(t, alice)
	h.post("/api/v1/editor/long-videos", token, longVideoBody, "Idempotency-Key", "k-1")
	const path = "/api/v1/editor/long-videos/20000000-0000-4000-8000-000000000002"
	if waiting := h.get(path, token); strings.Contains(waiting.Body.String(), `"voice"`) || len(asked) != 0 {
		t.Fatalf("a clip not on the timeline yet has no voice bar: %s", waiting.Body)
	}
	v := fake.saved["20000000-0000-4000-8000-000000000002"]
	v.Parts[0].MediaID = "50000000-0000-4000-8000-000000000005"
	fake.saved[v.ID] = v
	read := h.get(path, token)
	if !strings.Contains(read.Body.String(), `"voice":"cloning"`) || askedFor != alice || len(asked) != 1 {
		t.Fatalf("the clip's voice state is read for its owner only: %s (%s %v)", read.Body, askedFor, asked)
	}
	if strings.Contains(read.Body.String(), "secret") {
		t.Fatalf("the browser saw a job id: %s", read.Body)
	}
}
