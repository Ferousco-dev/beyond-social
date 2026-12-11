package kietools

import (
	"context"
	"errors"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

type faces struct {
	url   string
	err   error
	asked string
}

func (f *faces) Face(_ context.Context, _, look, _ string) (string, error) {
	f.asked = look
	return f.url, f.err
}

type wavFetcher struct{ seconds int }

func (w wavFetcher) Fetch(context.Context, string, int64) ([]byte, error) {
	return wavFile(w.seconds), nil
}

func TestATalkingPartIsLipSyncedToTheSharedFaceOfItsLook(t *testing.T) {
	face := &faces{url: "https://kie.example/face.jpg"}
	b := Builder{Files: &files{}, Fetcher: wavFetcher{seconds: 8}, Uploader: &uploader{}, Faces: face}
	job := jobs.Job{UserID: "u", Input: map[string]any{"look": "Ada, 40, flour on her apron, in her bakery", "aspect_ratio": "9:16", "audio_url": "https://kie.example/voice.mp3", "prompt": "Ada greets the viewer", "seconds": float64(8)}}
	p, err := b.BuildTalk(context.Background(), job)
	if err != nil {
		t.Fatal(err)
	}
	if p.Model != ModelTalk || p.Input["image_url"] != face.url || face.asked != "Ada, 40, flour on her apron, in her bakery" {
		t.Fatalf("talk = %+v, face asked for %q", p, face.asked)
	}
}

func TestATalkingPartWaitsWhileItsFaceIsStillBeingDrawn(t *testing.T) {
	b := Builder{Files: &files{}, Fetcher: wavFetcher{seconds: 8}, Uploader: &uploader{}, Faces: &faces{err: ErrFaceDrawing}}
	job := jobs.Job{UserID: "u", Input: map[string]any{"look": "Ada", "aspect_ratio": "9:16", "audio_url": "https://kie.example/voice.mp3", "prompt": "hi", "seconds": float64(8)}}
	if _, err := b.BuildTalk(context.Background(), job); !errors.Is(err, transform.ErrNotReady) {
		t.Fatalf("err = %v, want ErrNotReady", err)
	}
}

func TestATalkNeedsAPictureOrALook(t *testing.T) {
	if _, err := ParseTalk(map[string]any{"audio_url": "https://kie.example/v.mp3", "prompt": "hi", "seconds": float64(5)}); err == nil {
		t.Fatal("a talk with no face was accepted")
	}
	if _, err := ParseTalk(map[string]any{"look": "Ada", "aspect_ratio": "9:16", "audio_url": "https://kie.example/v.mp3", "prompt": "hi", "seconds": float64(5)}); err != nil {
		t.Fatalf("a talk with a look was refused: %v", err)
	}
	if _, err := ParseTalk(map[string]any{"look": "Ada", "aspect_ratio": "4:5", "audio_url": "https://kie.example/v.mp3", "prompt": "hi", "seconds": float64(5)}); err == nil {
		t.Fatal("an unknown aspect ratio was accepted")
	}
}

type speechJobs struct{ job jobs.Job }

func (s speechJobs) Get(context.Context, string, string) (jobs.Job, error) { return s.job, nil }

type submitted struct {
	jobType string
	args    map[string]any
}

func (s *submitted) Create(_ context.Context, _, jobType string, input map[string]any, _ string) (jobs.Job, bool, error) {
	s.jobType, s.args = jobType, input
	return jobs.Job{ID: "talk-1"}, true, nil
}
func (s *submitted) CountActive(context.Context, string, string) (int, error) { return 0, nil }

func TestATalkingSceneIsChargedForHowLongItsVoiceRuns(t *testing.T) {
	voice := jobs.Job{ID: "v1", Type: JobSpeech, Status: jobs.StatusCompleted, Result: map[string]any{"audio_url": "https://kie.example/voice.mp3"}}
	sink := &submitted{}
	svc := NewTalkingScenes(speechJobs{job: voice}, wavFetcher{seconds: 7}, NewService(sink))
	if _, _, err := svc.Submit(context.Background(), "u", TalkingScene{VoiceJobID: "v1", Look: "Ada", AspectRatio: "9:16", Prompt: "Ada greets the viewer"}, "k"); err != nil {
		t.Fatal(err)
	}
	if sink.jobType != JobTalk || sink.args["seconds"] != float64(7) || sink.args["audio_url"] != "https://kie.example/voice.mp3" || sink.args["look"] != "Ada" {
		t.Fatalf("submitted %s %+v", sink.jobType, sink.args)
	}
}

func TestATalkingSceneNeedsAFinishedVoiceOfItsOwn(t *testing.T) {
	for name, voice := range map[string]jobs.Job{
		"unfinished": {ID: "v1", Type: JobSpeech, Status: jobs.StatusRunning},
		"not speech": {ID: "v1", Type: JobTalk, Status: jobs.StatusCompleted, Result: map[string]any{"audio_url": "https://kie.example/v.mp3"}},
	} {
		svc := NewTalkingScenes(speechJobs{job: voice}, wavFetcher{seconds: 7}, NewService(&submitted{}))
		if _, _, err := svc.Submit(context.Background(), "u", TalkingScene{VoiceJobID: "v1", Look: "Ada", AspectRatio: "9:16", Prompt: "x"}, "k"); err == nil {
			t.Fatalf("%s voice was accepted", name)
		}
	}
}
