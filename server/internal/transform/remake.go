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
// be checked; it is then passed through as it is.
type Checker func(ctx context.Context, job jobs.Job, url string) (Verdict, error)

// A clip the check finds broken is made again once, at our cost. While that
// happens the job's provider task id holds the first task's id behind this
// prefix: a callback for the first task no longer matches, a crash mid-way
// resubmits safely, and the unique index on task ids still holds.
const (
	remakePrefix  = "remake:"
	stageRemaking = "remaking"
	// checkTimeout covers fetching and watching the clip. With the finisher's
	// three minutes it stays inside HandleTimeout.
	checkTimeout = 75 * time.Second
	resultRemake = "remake"
)

// firstAttempt is the broken clip a remake replaces.
type firstAttempt struct {
	URL      string
	Score    int
	Problems []string
}

func remaking(job jobs.Job) bool { return strings.HasPrefix(job.ProviderTaskID, remakePrefix) }

// firstOf reads the first attempt saved when a remake started.
func firstOf(job jobs.Job) (firstAttempt, bool) {
	saved, ok := job.Result[resultRemake].(map[string]any)
	if !ok {
		return firstAttempt{}, false
	}
	first := firstAttempt{URL: str(saved, "first_url")}
	if score, ok := saved["first_score"].(float64); ok {
		first.Score = int(score)
	} else if score, ok := saved["first_score"].(int); ok {
		first.Score = score
	}
	first.Problems = stringsOf(saved["first_problems"])
	return first, first.URL != ""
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

// review checks a finished clip. It returns the clip to deliver and what to
// say about its quality, or no clip when a remake has started instead.
func (p *Processor) review(ctx context.Context, job jobs.Job, urls []string) ([]string, map[string]any) {
	check, ok := p.Checks[job.Type]
	if !ok || len(urls) == 0 {
		return urls, nil
	}
	first, again := firstOf(job)
	// The check and the finisher together can outlast the claim's lease, so
	// the lease is pushed out first and no other worker picks the job up.
	held := p.now().Add(Lease + checkTimeout)
	if !p.advance(ctx, job, jobs.Update{NextRun: &held}) {
		return nil, nil
	}
	cctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), checkTimeout)
	defer cancel()
	verdict, err := check(cctx, job, urls[0])
	if err != nil {
		slog.Warn("quality check failed, delivering the clip unchecked", "job_id", job.ID, "error", err)
		if again {
			return urls, jobs.Quality{Remade: true, FirstProblems: first.Problems}.Map()
		}
		return urls, nil
	}
	if !again {
		if !verdict.Broken {
			return urls, nil
		}
		if p.startRemake(ctx, job, urls[0], verdict) {
			return nil, nil
		}
		return urls, jobs.Quality{Problems: verdict.Problems, Refunded: true}.Map()
	}
	if !verdict.Broken {
		return urls, jobs.Quality{Remade: true, FirstProblems: first.Problems}.Map()
	}
	if first.Score > verdict.Score {
		return []string{first.URL}, jobs.Quality{Remade: true, Problems: first.Problems, Refunded: true}.Map()
	}
	return urls, jobs.Quality{Remade: true, Problems: verdict.Problems, Refunded: true}.Map()
}

// startRemake keeps the broken clip and queues the job to be made again.
func (p *Processor) startRemake(ctx context.Context, job jobs.Job, url string, v Verdict) bool {
	slog.Info("clip failed its quality check, making it again", "job_id", job.ID, "problems", v.Problems)
	taskID := remakePrefix + job.ProviderTaskID
	next := p.now()
	return p.advance(ctx, job, jobs.Update{
		Stage: ptr(stageRemaking), Progress: ptr(40), ProviderTaskID: &taskID, NextRun: &next,
		Result: map[string]any{resultRemake: map[string]any{
			"first_url": url, "first_score": v.Score, "first_problems": v.Problems, "started_at": p.now().UTC().Format(time.RFC3339),
		}},
	})
}

// keepFirst delivers the first clip, refunded, when its remake cannot be made.
// Nothing was made a second time (KIE does not charge a failed task), so the
// clip is not marked remade.
func (p *Processor) keepFirst(ctx context.Context, job jobs.Job, first firstAttempt) {
	urls := []string{first.URL}
	p.finish(ctx, job, urls)
	result := p.result(job.Type, urls)
	result[jobs.ResultQuality] = jobs.Quality{Problems: first.Problems, Refunded: true}.Map()
	saveCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	if p.advance(saveCtx, job, jobs.Update{Status: jobs.StatusCompleted, Stage: ptr(stageDone), Progress: ptr(100), Result: result}) {
		p.notifyVideoReady(job)
	}
}

// startedAt is when the job's time limit counts from: its creation, or the
// start of its remake, which gets the full time again.
func startedAt(job jobs.Job) time.Time {
	saved, ok := job.Result[resultRemake].(map[string]any)
	if !ok {
		return job.CreatedAt
	}
	if at, err := time.Parse(time.RFC3339, str(saved, "started_at")); err == nil && at.After(job.CreatedAt) {
		return at
	}
	return job.CreatedAt
}
