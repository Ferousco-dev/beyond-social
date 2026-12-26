package alerts

import (
	"context"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

// KindJobFailed is a video, voice or link job that failed. It is sent and not
// stored: the jobs table already holds every one of them.
const KindJobFailed = "job_failed"

// JobAlertEvery is the least time between two messages about the same kind of
// job, so one bad video cannot send twenty. The next message counts the ones held back.
const JobAlertEvery = 10 * time.Minute

// JobWatch tells operators the moment a job fails.
type JobWatch struct {
	sender Sender
	now    func() time.Time

	mu   sync.Mutex
	last map[string]time.Time
	held map[string]int
}

func NewJobWatch(sender Sender) *JobWatch {
	return &JobWatch{sender: sender, now: time.Now, last: map[string]time.Time{}, held: map[string]int{}}
}

// JobFinished implements jobs.Observer. It never holds up the job.
func (w *JobWatch) JobFinished(ctx context.Context, job jobs.Job) {
	if job.Status != jobs.StatusFailed {
		return
	}
	count, ok := w.due(job.Type)
	if !ok {
		return
	}
	reason := clip(job.Error, MaxMessage)
	if reason == "" {
		reason = "no reason given"
	}
	alert := Alert{Kind: KindJobFailed, Provider: job.Type, Resource: job.ID, Count: count,
		Message: strings.ReplaceAll(job.Type, "_", " ") + " failed. " + chatSafe(reason)}
	go func() {
		sendCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		if err := w.sender.Send(sendCtx, alert); err != nil {
			slog.Warn("job alert delivery failed", "job_id", job.ID, "error", err)
		}
	}()
}

func (w *JobWatch) due(kind string) (int, bool) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.held[kind]++
	if last, seen := w.last[kind]; seen && w.now().Sub(last) < JobAlertEvery {
		return 0, false
	}
	count := w.held[kind]
	w.last[kind], w.held[kind] = w.now(), 0
	return count, true
}
