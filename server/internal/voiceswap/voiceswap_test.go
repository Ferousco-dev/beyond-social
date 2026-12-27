package voiceswap

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
)

const (
	testKey = "test-key-not-real"
	voiceID = "9f0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10"
)

type elevenLabs struct {
	mu       sync.Mutex
	voices   map[string]string
	calls    []string
	keys     []string
	clones   int
	convert  map[string]string
	failWith int
}

func (e *elevenLabs) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.calls = append(e.calls, r.Method+" "+r.URL.Path)
	e.keys = append(e.keys, r.Header.Get("xi-api-key"))
	if e.failWith != 0 && strings.HasPrefix(r.URL.Path, "/v1/voice-changer/") {
		w.WriteHeader(e.failWith)
		return
	}
	switch {
	case r.Method == http.MethodGet && r.URL.Path == "/v2/voices":
		out := `{"voices":[`
		first := true
		for name, id := range e.voices {
			if !strings.Contains(name, r.URL.Query().Get("search")) {
				continue
			}
			if !first {
				out += ","
			}
			first = false
			out += `{"voice_id":"` + id + `","name":"` + name + `"}`
		}
		_, _ = io.WriteString(w, out+`],"has_more":false}`)
	case r.Method == http.MethodPost && r.URL.Path == "/v1/voices/add":
		_ = r.ParseMultipartForm(1 << 20)
		e.clones++
		e.voices[r.FormValue("name")] = "voice-" + r.FormValue("name")
		_, _ = io.WriteString(w, `{"voice_id":"voice-`+r.FormValue("name")+`","requires_verification":false}`)
	case r.Method == http.MethodPost && strings.HasPrefix(r.URL.Path, "/v1/voice-changer/"):
		_ = r.ParseMultipartForm(1 << 20)
		e.convert = map[string]string{"voice": strings.TrimPrefix(r.URL.Path, "/v1/voice-changer/"), "model_id": r.FormValue("model_id"), "accent_strength": r.FormValue("accent_strength"), "format": r.URL.Query().Get("output_format")}
		_, _ = io.WriteString(w, "their-voice")
	default:
		w.WriteHeader(http.StatusNotFound)
	}
}

type files struct {
	stored map[string][]byte
	loads  int
}

func (f *files) Load(_ context.Context, _, id string, _ int64) ([]byte, string, error) {
	f.loads++
	return []byte("recording-" + id), "audio/mp4", nil
}

func (f *files) ReplaceVideo(_ context.Context, _, jobID, _ string, data []byte) (media.Descriptor, error) {
	f.stored[jobID] = data
	return media.Descriptor{}, nil
}

type fetched struct{}

func (fetched) Fetch(context.Context, string, int64) ([]byte, error) { return []byte("clip"), nil }

func swapper(t *testing.T, key string) (Swapper, *elevenLabs, *files) {
	t.Helper()
	fake := &elevenLabs{voices: map[string]string{}}
	server := httptest.NewServer(fake)
	t.Cleanup(server.Close)
	kept := &files{stored: map[string][]byte{}}
	keyOf := provider.StaticKey(key)
	if key == "" {
		keyOf = func(context.Context) (string, error) { return "", provider.ErrNotConfigured("elevenlabs") }
	}
	return Swapper{
		Voices: Client{Key: keyOf, BaseURL: server.URL},
		Files:  kept,
		Fetch:  fetched{},
		SoundOf: func(_ context.Context, video []byte) ([]byte, error) {
			return append([]byte("sound-of-"), video...), nil
		},
		Level: func(_ context.Context, sound []byte, _ float64) ([]byte, error) {
			return append([]byte("clean-"), sound...), nil
		},
		Mix: func(_ context.Context, video, sound []byte) ([]byte, error) {
			return []byte(string(video) + "+" + string(sound)), nil
		},
	}, fake, kept
}

func clipJob(id string, input map[string]any) jobs.Job {
	base := map[string]any{
		"scenes":          []any{map[string]any{"prompt": "She walks to the window.\nsays: This is the living room.", "seconds": 8}},
		"sound":           true,
		"voice_media_id":  voiceID,
		"person_media_id": "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10",
	}
	for k, v := range input {
		base[k] = v
	}
	return jobs.Job{ID: id, UserID: "7a1c3e5f-2b4d-4f6a-8c0e-1d3f5a7b9c21", Type: generate.JobType, Input: base}
}

func TestWithNoElevenLabsKeyTheClipKeepsTheVoiceTheVideoModelGaveIt(t *testing.T) {
	f, fake, kept := swapper(t, "")
	if err := f.Swap(t.Context(), clipJob("job-1", nil), "https://kie.example/clip.mp4"); err != nil {
		t.Fatalf("no key is not a failure: %v", err)
	}
	if len(fake.calls) != 0 || len(kept.stored) != 0 {
		t.Fatalf("nothing is sent or kept without a key: calls %v stored %d", fake.calls, len(kept.stored))
	}
}

func TestWithAKeyTheClipGetsThePersonsOwnVoiceUnderTheSamePicture(t *testing.T) {
	f, fake, kept := swapper(t, testKey)
	if err := f.Swap(t.Context(), clipJob("job-1", nil), "https://kie.example/clip.mp4"); err != nil {
		t.Fatal(err)
	}
	if got := string(kept.stored["job-1"]); got != "clip+their-voice" {
		t.Fatalf("the picture is kept and only the sound is replaced, got %q", got)
	}
	want := map[string]string{"voice": "voice-" + VoiceName(voiceID), "model_id": "eleven_voice_changer_v2", "accent_strength": "1", "format": "mp3_44100_128"}
	for k, v := range want {
		if fake.convert[k] != v {
			t.Fatalf("%s was %q, want %q: the old default model is English only and keeps the wrong accent", k, fake.convert[k], v)
		}
	}
	for _, key := range fake.keys {
		if key != testKey {
			t.Fatalf("every request carries the saved key, got %q", key)
		}
	}
}

func TestAPersonsVoiceIsClonedOnceAndNotOnceAClip(t *testing.T) {
	f, fake, kept := swapper(t, testKey)
	for _, id := range []string{"job-1", "job-2", "job-3"} {
		if err := f.Swap(t.Context(), clipJob(id, nil), "https://kie.example/clip.mp4"); err != nil {
			t.Fatal(err)
		}
	}
	if fake.clones != 1 || kept.loads != 1 || len(kept.stored) != 3 {
		t.Fatalf("three clips made %d clones from %d reads of the recording and kept %d clips", fake.clones, kept.loads, len(kept.stored))
	}
}

func TestAClipWithNoWordsOrNoRecordingIsLeftAsItIs(t *testing.T) {
	silent := map[string]any{"sound": false}
	noWords := map[string]any{"scenes": []any{map[string]any{"prompt": "A slow push in on the sofa.", "seconds": 5}}}
	noRecording := map[string]any{"voice_media_id": ""}
	for name, input := range map[string]map[string]any{"silent": silent, "no words": noWords, "no recording": noRecording} {
		f, fake, kept := swapper(t, testKey)
		if err := f.Swap(t.Context(), clipJob("job-1", input), "https://kie.example/clip.mp4"); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if len(fake.calls) != 0 || len(kept.stored) != 0 {
			t.Fatalf("%s: there is no voice to swap, yet %v was sent", name, fake.calls)
		}
	}
}

func TestWhenTheSwapFailsTheClipIsKeptAsTheModelMadeItAndTheKeyIsNotInTheError(t *testing.T) {
	f, fake, kept := swapper(t, testKey)
	fake.failWith = http.StatusPaymentRequired
	err := f.Swap(t.Context(), clipJob("job-1", nil), "https://kie.example/clip.mp4")
	if err == nil || len(kept.stored) != 0 {
		t.Fatalf("a failed swap must not keep a half-made clip: err %v stored %d", err, len(kept.stored))
	}
	if strings.Contains(err.Error(), testKey) {
		t.Fatalf("the key is in the error: %v", err)
	}
	f.Mix = func(context.Context, []byte, []byte) ([]byte, error) { return nil, errors.New("ffmpeg stopped") }
	fake.failWith = 0
	if err := f.Swap(t.Context(), clipJob("job-2", nil), "https://kie.example/clip.mp4"); err == nil || len(kept.stored) != 0 {
		t.Fatalf("a clip that could not be put back together is not kept: %v", err)
	}
}

func TestOnlyAClipThatWillBeSwappedSaysSo(t *testing.T) {
	on, _, _ := swapper(t, testKey)
	off, fake, _ := swapper(t, "")
	if !on.Wanted(t.Context(), clipJob("job-1", nil)) {
		t.Fatal("a spoken clip with a recording and a key is swapped")
	}
	if off.Wanted(t.Context(), clipJob("job-1", nil)) || on.Wanted(t.Context(), clipJob("job-1", map[string]any{"sound": false})) {
		t.Fatal("no key or no words means no swap, so nobody is shown a bar for nothing")
	}
	if len(fake.calls) != 0 {
		t.Fatalf("asking whether a clip is swapped sends nothing: %v", fake.calls)
	}
}
