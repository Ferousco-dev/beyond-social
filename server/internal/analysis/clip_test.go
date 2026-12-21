package analysis

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

func TestAChosenPartIsAllTheModelWatches(t *testing.T) {
	r := newRig(&fakeWatcher{reply: goodReply}, fakeResolver{url: "https://cdn.example/v.mp4"}, fakeFetcher{data: mp4})
	j, _, err := r.jobs.Create(context.Background(), "u1", JobType, map[string]any{"url": "https://www.tiktok.com/@a/video/1", "clip_start": 12.5, "clip_end": 40.0}, "")
	if err != nil {
		t.Fatal(err)
	}
	r.p.Handle(context.Background(), j)
	if len(r.w.got) != 1 || r.w.got[0].Start != 12500*time.Millisecond || r.w.got[0].End != 40*time.Second {
		t.Fatalf("model was given %+v", r.w.got)
	}
}

func TestWithoutAChosenPartTheWholeVideoIsWatched(t *testing.T) {
	r := newRig(&fakeWatcher{reply: goodReply}, fakeResolver{url: "https://cdn.example/v.mp4"}, fakeFetcher{data: mp4})
	r.p.Handle(context.Background(), r.job(t, "https://www.tiktok.com/@a/video/1"))
	if len(r.w.got) != 1 || r.w.got[0].Start != 0 || r.w.got[0].End != 0 {
		t.Fatalf("model was given %+v", r.w.got)
	}
}

func TestANonsensePartIsRefusedBeforeAnythingIsQueued(t *testing.T) {
	r := newRig(&fakeWatcher{}, fakeResolver{}, fakeFetcher{})
	svc := NewService(r.jobs)
	link, _ := ParseLink("https://www.tiktok.com/@a/video/1")
	for name, clip := range map[string]Clip{
		"backwards": {Start: 30, End: 10},
		"too short": {Start: 10, End: 10.5},
		"negative":  {Start: -5, End: 10},
		"too long":  {Start: 0, End: MaxClipSeconds + 1},
	} {
		t.Run(name, func(t *testing.T) {
			_, _, err := svc.Queue(context.Background(), "u1", Request{Link: link, Clip: clip}, "")
			if !errors.Is(err, ErrBadClip) {
				t.Fatalf("err = %v, want ErrBadClip", err)
			}
		})
	}
	job, _, err := svc.Queue(context.Background(), "u1", Request{Link: link, Clip: Clip{Start: 5, End: 20}}, "")
	if err != nil || job.Input["clip_start"] != 5.0 || job.Input["clip_end"] != 20.0 || job.Status != jobs.StatusQueued {
		t.Fatalf("a good part was not queued: %+v %v", job, err)
	}
}
