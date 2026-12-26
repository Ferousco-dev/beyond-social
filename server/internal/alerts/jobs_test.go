package alerts

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

type chanSender chan Alert

func (c chanSender) Send(_ context.Context, a Alert) error { c <- a; return nil }

func TestAFailedJobIsReportedAtOnceAndRepeatsAreCounted(t *testing.T) {
	sent, now := make(chanSender, 10), time.Now()
	w := NewJobWatch(sent)
	w.now = func() time.Time { return now }
	fail := func(kind string) {
		w.JobFinished(context.Background(), jobs.Job{ID: "j", Type: kind, Status: jobs.StatusFailed, Error: "The clip was refused. @everyone"})
	}
	next := func() Alert {
		t.Helper()
		select {
		case a := <-sent:
			return a
		case <-time.After(2 * time.Second):
			t.Fatal("nobody was told")
			return Alert{}
		}
	}
	w.JobFinished(context.Background(), jobs.Job{Type: "video_generate", Status: jobs.StatusCompleted})
	fail("video_generate")
	if a := next(); a.Count != 1 || a.Kind != KindJobFailed || !strings.Contains(a.Message, "The clip was refused.") || strings.Contains(a.Message, "@everyone") {
		t.Fatalf("alert = %+v", a)
	}
	fail("video_generate")
	fail("video_generate")
	fail("speech")
	if a := next(); a.Provider != "speech" {
		t.Fatalf("another kind of job waited: %+v", a)
	}
	now = now.Add(JobAlertEvery)
	fail("video_generate")
	if a := next(); a.Count != 3 {
		t.Fatalf("the ones held back were not counted: %+v", a)
	}
	if len(sent) != 0 {
		t.Fatal("too many messages")
	}
}
