package transform

import (
	"context"
	"errors"
	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
	"log/slog"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
)

// Provider is the part of the KIE client the processor uses.
type Provider interface {
	Upload(ctx context.Context, fileName, mimeType string, data []byte) (string, error)
	CreateTask(ctx context.Context, r kie.TaskRequest) (string, error)
	CreateModelTask(ctx context.Context, model string, input map[string]any, callbackURL string) (string, error)
	GetTask(ctx context.Context, taskID string) (kie.Task, error)
}

// Fetcher downloads untrusted media with size and address limits.
type Fetcher interface {
	Fetch(ctx context.Context, rawURL string, maxBytes int64) ([]byte, error)
}

// Stages, shown to the user as coarse progress.
const (
	stagePreparing  = "preparing"
	stageUploading  = "uploading"
	stageSubmitting = "submitting"
	stageGenerating = "generating"
	stageDone       = "done"
)

const (
	Lease          = 5 * time.Minute
	HandleTimeout  = 4*time.Minute + 30*time.Second
	maxJobAge      = 30 * time.Minute
	maxAttempts    = 3
	fastPoll       = 10 * time.Second
	slowPoll       = 20 * time.Second
	fastPollWindow = 2 * time.Minute

	msgTooLarge    = "That video is larger than the 10 MB limit for transformations."
	msgUnusable    = "That video could not be used. Try a different one."
	msgUnavailable = "The video service is unavailable right now. Please try again shortly."
	msgInterrupted = "The request was interrupted before it could be confirmed. Please try again."
	// MsgNoProviderCredit is what a person is told when the video provider has run
	// out of credit. It is our problem, not theirs, and an admin has been alerted.
	MsgNoProviderCredit = "We can't generate videos at the moment. Something went wrong on our side and we have been told. Please try again later."
	// MsgAdminNoProviderCredit is the same failure told to an admin, who can fix it.
	MsgAdminNoProviderCredit = "Check your kie.ai account: its credit is not enough for this task. Top it up, then try again."
	msgFailed                = "The video could not be generated. Try a different video or prompt."
	msgTimedOut              = "The video took too long to generate. Please try again."
)

// Prepared is a KIE task ready to submit: the model and its own input.
type Prepared struct {
	Model string
	Input map[string]any
}

// ErrNotReady is a builder saying it is waiting on something it started, such
// as a hero photo being drawn. The job is looked at again shortly, without
// holding the worker and without counting as a failed attempt.
var ErrNotReady = errors.New("not ready yet")

// notReadyDelay is how soon a job that was not ready is looked at again.
const notReadyDelay = 10 * time.Second

// UserError is a problem a builder found that retrying cannot fix. Its message
// is shown to the user as the reason the job failed.
type UserError struct{ Message string }

func (e *UserError) Error() string { return e.Message }

// Builder prepares a job of some other type (uploading its inputs, composing
// its prompt) so this processor can submit it and follow it to completion.
type Builder func(ctx context.Context, job jobs.Job) (Prepared, error)

// Finisher works on a job's finished files before the job is marked done, such
// as copying them into the user's storage with their sound put back. It is best
// effort: an error is logged and the job still completes with the provider's
// files.
type Finisher func(ctx context.Context, job jobs.Job, urls []string) error

// finishTimeout bounds a finisher, well inside the worker's lease.
const finishTimeout = 3 * time.Minute

type Processor struct {
	// Builders handle job types other than a video transformation.
	Builders map[string]Builder
	// Finishers run once a job of their type succeeds. Types not listed have none.
	Finishers map[string]Finisher
	// ResultKeys names where a job type's finished file is stored in its
	// result. Types not listed make videos, stored as video_url.
	ResultKeys map[string]string
	// Checks watch a finished clip of their job type; a broken one is made
	// again once (see remake.go). Types not listed are delivered unchecked.
	Checks      map[string]Checker
	Jobs        *jobs.Service
	Provider    Provider
	Fetcher     Fetcher
	Resolver    Resolver
	CallbackURL string // empty when no public URL is configured; polling still works
	Alerts      alerts.Reporter
	// Notifier sends completion emails for jobs that opted in. Nil skips them.
	Notifier VideoNotifier
	// IsAdmin says whether a job's owner is an admin, so an out-of-credit failure
	// tells them what to fix. Nil words every failure for a normal user.
	IsAdmin func(ctx context.Context, userID string) (bool, error)
	Now     func() time.Time
}

// noCreditMessage words an out-of-credit failure for whoever started the job.
func (p *Processor) noCreditMessage(ctx context.Context, userID string) string {
	if p.IsAdmin != nil {
		if admin, err := p.IsAdmin(ctx, userID); err == nil && admin {
			return MsgAdminNoProviderCredit
		}
	}
	return MsgNoProviderCredit
}

// VideoNotifier tells an owner their video finished, or that it could not be made.
type VideoNotifier interface {
	VideoReady(userID string)
	VideoFailed(userID string)
}

func (p *Processor) now() time.Time {
	if p.Now != nil {
		return p.Now()
	}
	return time.Now()
}

// Handle advances one claimed job by one step.
func (p *Processor) Handle(ctx context.Context, job jobs.Job) {
	switch {
	case p.now().Sub(startedAt(job)) > maxJobAge:
		p.expire(ctx, job)
	case job.Stage == stageSubmitting:
		// The previous worker died around the submit call. The task may or may
		// not exist at KIE, and submitting again could bill twice, so stop here.
		// A saved task id is recorded together with a later stage, so this
		// never catches a job whose task was recorded.
		slog.Error("job interrupted while submitting", "job_id", job.ID)
		p.fail(ctx, job, msgInterrupted)
	case remaking(job):
		p.submit(ctx, job)
	case job.ProviderTaskID != "":
		p.poll(ctx, job)
	default:
		p.submit(ctx, job)
	}
}

// Reconcile re-reads one task from KIE. Callbacks only name the task; the
// outcome always comes from KIE's API, so a forged or replayed callback cannot
// change a job. Unknown tasks and finished jobs are ignored.
func (p *Processor) Reconcile(ctx context.Context, taskID string) {
	job, err := p.Jobs.ByProviderTask(ctx, taskID)
	if err != nil || job.Status.Terminal() {
		return
	}
	if _, checked := p.Checks[job.Type]; checked {
		// Watching the clip takes longer than a callback may hold the request,
		// and only the worker holding the job's lease may start a remake, so
		// the callback only makes the job due now.
		// A next run minutes away is a worker's held lease while it checks the
		// clip; pulling it forward would let a second worker check it too.
		now := p.now()
		if job.NextRunAt == nil || job.NextRunAt.Sub(now) <= slowPoll {
			p.advance(ctx, job, jobs.Update{NextRun: &now})
		}
		return
	}
	p.poll(ctx, job)
}

func (p *Processor) result(jobType string, urls []string) map[string]any {
	if key, ok := p.ResultKeys[jobType]; ok {
		// Every file is kept: a music request makes two tracks to choose from.
		return map[string]any{key: urls[0], key + "s": urls}
	}
	return map[string]any{"video_url": urls[0], "video_urls": urls}
}

func (p *Processor) poll(ctx context.Context, job jobs.Job) {
	task, err := p.Provider.GetTask(ctx, job.ProviderTaskID)
	if err != nil {
		if ctx.Err() != nil {
			return
		}
		slog.Warn("task lookup failed", "job_id", job.ID, "error", err)
		alerts.Report(ctx, p.Alerts, err, alerts.Context{Source: "video transform", UserID: job.UserID, Resource: job.ID})
		if provider.IsTransient(err) {
			p.reschedule(ctx, job, slowPoll)
			return
		}
		p.fail(ctx, job, msgFailed)
		return
	}
	switch task.State {
	case kie.StateSuccess:
		p.deliver(ctx, job, task)
	case kie.StateFailed:
		slog.Warn("generation failed at provider", "job_id", job.ID, "code", task.FailCode, "reason", task.FailMsg)
		p.fail(ctx, job, msgFailed)
	default:
		delay := slowPoll
		if p.now().Sub(job.CreatedAt) < fastPollWindow {
			delay = fastPoll
		}
		next := p.now().Add(delay)
		progress := max(job.Progress, 40+task.Progress*60/100)
		p.advance(ctx, job, jobs.Update{Progress: &progress, NextRun: &next})
	}
}

// deliver records a video the provider finished.
func (p *Processor) deliver(ctx context.Context, job jobs.Job, task kie.Task) {
	urls, quality := p.review(ctx, job, task.ResultURLs)
	if urls == nil {
		return
	}
	p.finish(ctx, job, urls)
	result := p.result(job.Type, urls)
	if quality != nil {
		result[jobs.ResultQuality] = quality
	}
	saveCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	p.advance(saveCtx, job, jobs.Update{
		Status: jobs.StatusCompleted, Stage: ptr(stageDone), Progress: ptr(100), Result: result,
	})
	p.notifyVideoReady(job)
}

// expire ends a job that has run past its age limit. The provider is asked one
// last time first: a video it finished while this server was down or restarting
// has been paid for, so it is delivered instead of refunded and thrown away.
func (p *Processor) expire(ctx context.Context, job jobs.Job) {
	if job.ProviderTaskID == "" || job.Stage == stageSubmitting {
		p.fail(ctx, job, msgTimedOut)
		return
	}
	task, err := p.Provider.GetTask(ctx, job.ProviderTaskID)
	if err != nil {
		if ctx.Err() != nil {
			return
		}
		slog.Warn("last task lookup failed", "job_id", job.ID, "error", err)
		p.fail(ctx, job, msgTimedOut)
		return
	}
	if task.State == kie.StateSuccess {
		p.deliver(ctx, job, task)
		return
	}
	p.fail(ctx, job, msgTimedOut)
}

// finish runs the job type's finisher, if it has one. It runs detached from the
// caller, so a callback request that ends early does not cut it short.
func (p *Processor) finish(ctx context.Context, job jobs.Job, urls []string) {
	f, ok := p.Finishers[job.Type]
	if !ok || len(urls) == 0 {
		return
	}
	fctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), finishTimeout)
	defer cancel()
	if err := f(fctx, job, urls); err != nil {
		slog.Warn("finishing job failed, keeping the provider's files", "job_id", job.ID, "type", job.Type, "error", err)
	}
}

func (p *Processor) reschedule(ctx context.Context, job jobs.Job, after time.Duration) {
	next := p.now().Add(after)
	p.advance(ctx, job, jobs.Update{NextRun: &next})
}

func (p *Processor) fail(ctx context.Context, job jobs.Job, message string) {
	if first, ok := firstOf(job); ok {
		slog.Warn("remake failed, delivering the first clip refunded", "job_id", job.ID, "reason", message)
		p.keepFirst(ctx, job, first)
		return
	}
	// Detached so the failure is recorded even while shutting down.
	saveCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	if p.advance(saveCtx, job, jobs.Update{Status: jobs.StatusFailed, Error: message}) && p.Notifier != nil {
		if notify, _ := job.Input["notify_email"].(bool); notify {
			p.Notifier.VideoFailed(job.UserID)
		}
	}
}

// notifyVideoReady emails the owner when they opted in at submit time.
// Best effort: mail must never fail a finished generation.
func (p *Processor) notifyVideoReady(job jobs.Job) {
	if p.Notifier == nil {
		return
	}
	notify, _ := job.Input["notify_email"].(bool)
	if notify {
		p.Notifier.VideoReady(job.UserID)
	}
}

// advance applies an update and reports whether it took effect. A job that is
// already finished is not an error: it means another path got there first.
func (p *Processor) advance(ctx context.Context, job jobs.Job, u jobs.Update) bool {
	if _, err := p.Jobs.Advance(ctx, job.ID, u); err != nil {
		if !errors.Is(err, jobs.ErrInvalidTransition) && ctx.Err() == nil {
			slog.Error("advance job", "job_id", job.ID, "error", err)
		}
		return false
	}
	return true
}

func str(m map[string]any, key string) string {
	s, _ := m[key].(string)
	return s
}

func ptr[T any](v T) *T { return &v }
