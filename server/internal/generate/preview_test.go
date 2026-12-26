package generate

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

type countedUploads struct{ sent atomic.Int32 }

func (c *countedUploads) Upload(ctx context.Context, name, mime string, data []byte) (string, error) {
	c.sent.Add(1)
	return namedUploads{}.Upload(ctx, name, mime, data)
}

func previewService(engine string) *Service {
	return NewService(&recordJobs{}).WithEngine(func(context.Context) string { return engine })
}

func TestThePreviewIsExactlyWhatIsSent(t *testing.T) {
	for _, engine := range Engines {
		for name, c := range map[string]struct{ onScreen, image string }{
			"the person on their photo": {OnScreenPerson, adaPhoto},
			"the person in a room":      {OnScreenPerson, livingRoom},
			"a room alone":              {OnScreenPlace, livingRoom},
		} {
			uploads := &countedUploads{}
			b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: uploads, Director: &castDirector{castOut: "Rewritten."}}
			req, err := ParseArgs(checkedJob(engine, c.onScreen, c.image, "She waves.").Input)
			if err != nil {
				t.Fatal(err)
			}
			repo := &recordJobs{}
			s := NewService(repo).WithEngine(func(context.Context) string { return engine })
			shown, err := s.Preview(t.Context(), b, "u1", req)
			if err != nil {
				t.Fatalf("%q %s: %v", engine, name, err)
			}
			if n := uploads.sent.Load(); n != 0 {
				t.Fatalf("%q %s: looking sent %d files away", engine, name, n)
			}
			if _, _, err := s.Submit(t.Context(), "u1", req, "k"); err != nil {
				t.Fatal(err)
			}
			sent := buildWhenReady(t, b, jobs.Job{ID: "j1", UserID: "u1", Input: repo.input})
			if shown.Model != sent.Model || shown.Prompt == "" || shown.Prompt != sent.Input["prompt"] {
				t.Fatalf("%q %s: shown\n%s\nsent\n%v", engine, name, shown.Prompt, sent.Input["prompt"])
			}
			if got, want := shown.ImageMediaIDs, sentFiles(sent.Input, "first_frame_url", "image_urls", "reference_image_urls"); !reflect.DeepEqual(got, want) {
				t.Fatalf("%q %s: pictures shown %v, sent %v", engine, name, got, want)
			}
			if got, want := shown.VoiceMediaID, strings.Join(sentFiles(sent.Input, "reference_audio_urls"), ","); got != want {
				t.Fatalf("%q %s: voice shown %q, sent %q", engine, name, got, want)
			}
		}
	}
}

func sentFiles(input map[string]any, fields ...string) []string {
	out := []string{}
	for _, field := range fields {
		urls, _ := input[field].([]string)
		if one, ok := input[field].(string); ok {
			urls = []string{one}
		}
		for _, url := range urls {
			out = append(out, mediaIDOf(url[strings.LastIndex(url, "/")+1:]))
		}
	}
	return out
}

func TestAPreviewSaysWhenTheVoiceIsNotSent(t *testing.T) {
	req, err := ParseArgs(checkedJob(EngineSeedance2, OnScreenPlace, livingRoom, "A slow walk in.").Input)
	if err != nil {
		t.Fatal(err)
	}
	shown, err := previewService(EngineSeedance2).Preview(t.Context(), Builder{Pictures: voiced{1}}, "u1", req)
	if err != nil {
		t.Fatal(err)
	}
	if shown.VoiceMediaID != "" || strings.Contains(shown.Prompt, "Audio 1") {
		t.Fatalf("a one second recording is not sent, so it is not shown: %+v", shown)
	}
}

func TestOnlyACheckedClipHasAPreview(t *testing.T) {
	r := Request{Scenes: []Scene{{Prompt: "A street", Seconds: 8}}}
	if _, err := previewService(EngineSeedance2).Preview(t.Context(), Builder{}, "u1", r); !errors.Is(err, ErrInvalid) {
		t.Fatalf("a clip the director still writes cannot be shown: %v", err)
	}
}

func TestACheckedClipsModelIsTheOneItWasShownWith(t *testing.T) {
	picker, repo := &stubPicker{pick: EngineSeedance}, &recordJobs{}
	s := autoService(repo, []string{EngineSeedance, EngineSeedance2}, picker)
	req := Request{Scenes: []Scene{{Prompt: "She waves.", Seconds: 8}}, OnScreen: OnScreenPerson, PersonMediaID: adaPhoto}
	shown, err := s.Preview(t.Context(), Builder{Pictures: voiced{10}}, "u1", req)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Submit(t.Context(), "u1", req, "k"); err != nil {
		t.Fatal(err)
	}
	if shown.Model != ModelSeedance2 || repo.input["engine"] != EngineSeedance2 || len(picker.asked) != 0 {
		t.Fatalf("shown %s, made with %v, Gemini asked %d times", shown.Model, repo.input["engine"], len(picker.asked))
	}
}
