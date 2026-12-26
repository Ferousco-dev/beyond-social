package transform

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

// Verdict is what a check saw in a finished clip. Score runs from 1 to 10.
type Verdict struct {
	Broken   bool
	Score    int
	Problems []string
}

// Checker watches a finished clip of a job. An error means the clip could not
// be checked.
type Checker func(ctx context.Context, job jobs.Job, url string) (Verdict, error)

// checkTimeout covers fetching and watching one clip.
const checkTimeout = 75 * time.Second

// checkSlots keeps the clips being watched at once few: each is held in memory.
var checkSlots = make(chan struct{}, 2)

// checkDelivered watches a clip its owner already has and saves what is wrong
// with it. The provider is paid for a clip whatever it looks like, so a fault
// never holds the clip back, makes a second one or moves any credits.
func (p *Processor) checkDelivered(ctx context.Context, job jobs.Job, url string) {
	check, ok := p.Checks[job.Type]
	if !ok {
		return
	}
	ctx = context.WithoutCancel(ctx)
	p.checking.Go(func() {
		checkSlots <- struct{}{}
		defer func() { <-checkSlots }()
		cctx, cancel := context.WithTimeout(ctx, checkTimeout)
		defer cancel()
		verdict, err := check(cctx, job, url)
		if err != nil {
			slog.Warn("a delivered clip could not be checked", "job_id", job.ID, "error", err)
			return
		}
		if !verdict.Broken {
			return
		}
		slog.Info("a delivered clip has faults", "job_id", job.ID, "score", verdict.Score, "problems", verdict.Problems)
		if p.SaveFaults == nil {
			return
		}
		saveCtx, stop := context.WithTimeout(ctx, 5*time.Second)
		defer stop()
		if err := p.SaveFaults(saveCtx, job.ID, verdict.Problems); err != nil {
			slog.Error("save a clip's faults", "job_id", job.ID, "error", err)
		}
	})
}

// Clips used to be held back and made a second time when the check found a
// fault. A job caught in the middle of that keeps its first clip.
const remakePrefix = "remake:"

func remaking(job jobs.Job) bool { return strings.HasPrefix(job.ProviderTaskID, remakePrefix) }

func firstClip(job jobs.Job) string {
	saved, _ := job.Result["remake"].(map[string]any)
	return str(saved, "first_url")
}

func stringsOf(v any) []string {
	switch list := v.(type) {
	case []string:
		return list
	case []any:
		out := make([]string, 0, len(list))
		for _, item := range list {
			if s, ok := item.(string); ok {
				out = append(out, s)
			}
		}
		return out
	}
	return nil
}
