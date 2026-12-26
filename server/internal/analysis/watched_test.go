package analysis

import (
	"context"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

type watchedBefore struct{ link string }

func (w watchedBefore) LastWatched(_ context.Context, _, link, _ string) (jobs.Job, error) {
	if link == w.link {
		return jobs.Job{ID: "watched"}, nil
	}
	return jobs.Job{}, jobs.ErrNotFound
}

func TestAVideoIsWatchedAndPaidForOnce(t *testing.T) {
	seen, fresh := Link{URL: "https://www.tiktok.com/@a/video/1"}, Link{URL: "https://www.tiktok.com/@a/video/2"}
	made := &countingJobs{}
	s := NewService(made).WithWatched(watchedBefore{seen.URL})
	job, isNew, err := s.Queue(t.Context(), "u1", Request{Link: seen, MediaID: "a-new-copy"}, "key-1")
	if err != nil || isNew || job.ID != "watched" || made.created != 0 {
		t.Fatalf("the saved watch is used: %+v new=%v err=%v created=%d", job, isNew, err, made.created)
	}
	for name, req := range map[string]Request{
		"another video":     {Link: fresh},
		"with instructions": {Link: seen, Notes: "only the kitchen"},
		"one part of it":    {Link: seen, Clip: Clip{Start: 1, End: 5}},
	} {
		before := made.created
		if _, _, err := s.Queue(t.Context(), "u1", req, "key-2"); err != nil || made.created != before+1 {
			t.Fatalf("%s must be watched: %v", name, err)
		}
	}
}
