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
	"github.com/Ferousco-dev/beyond-social/server/internal/safenet"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

func (p *Processor) submit(ctx context.Context, job jobs.Job) {
	firstStage, firstProgress := stagePreparing, 5
	if remaking(job) {
		firstStage, firstProgress = stageRemaking, progress(job)
	}
	if !p.advance(ctx, job, jobs.Update{Status: jobs.StatusRunning, Stage: &firstStage, Progress: &firstProgress}) {
		return
	}
	if build, ok := p.Builders[job.Type]; ok {
		p.submitBuilt(ctx, job, build)
		return
	}
	platform := video.Platform(str(job.Input, "platform"))
	fileURL, err := p.Resolver.Resolve(ctx, platform, str(job.Input, "source_url"))
	if err != nil {
		p.prepFailed(ctx, job, err)
		return
	}
	data, err := p.Fetcher.Fetch(ctx, fileURL, kie.MaxInputBytes)
	if err != nil {
		p.prepFailed(ctx, job, err)
		return
	}
	mimeType, err := safenet.SniffVideo(data)
	if err != nil {
		p.prepFailed(ctx, job, err)
		return
	}

	p.advance(ctx, job, jobs.Update{Stage: ptr(stageUploading), Progress: ptr(max(20, progress(job)))})
	uploaded, err := p.Provider.Upload(ctx, job.ID+extension(mimeType), mimeType, data)
	if err != nil {
		p.prepFailed(ctx, job, err)
		return
	}

	// Recorded before the call that spends money: if we die between here and the
	// task ID being saved, recovery sees stage=submitting and refuses to resubmit.
	if !p.advance(ctx, job, jobs.Update{Stage: ptr(stageSubmitting), Progress: ptr(max(30, progress(job)))}) {
		return
	}
	taskID, err := p.Provider.CreateTask(ctx, kie.TaskRequest{
		Prompt: str(job.Input, "prompt"), VideoURL: uploaded,
		Duration: str(job.Input, "duration"), Resolution: str(job.Input, "resolution"),
		CallbackURL: p.CallbackURL,
	})
	if err != nil {
		p.submitFailed(ctx, job, err)
		return
	}
	next := p.now().Add(fastPoll)
	if _, err := p.Jobs.Advance(ctx, job.ID, jobs.Update{ProviderTaskID: &taskID, Stage: ptr(generatingStage(job)), Progress: ptr(40), NextRun: &next}); err != nil {
		// The task exists at KIE but we could not record it. Log the ID so it can
		// be matched by hand; the job will be failed as interrupted on recovery.
		slog.Error("could not record provider task", "job_id", job.ID, "task_id", taskID, "error", err)
	}
}

// prepFailed handles errors before anything has been billed, so retrying is safe.
func (p *Processor) prepFailed(ctx context.Context, job jobs.Job, err error) {
	if ctx.Err() != nil {
		return
	}
	alerts.Report(ctx, p.Alerts, err, alerts.Context{Source: "video transform", UserID: job.UserID, Resource: job.ID})
	slog.Warn("preparing video failed", "job_id", job.ID, "attempt", job.RetryCount+1, "error", err)
	var userErr *UserError
	switch {
	case errors.As(err, &userErr):
		p.fail(ctx, job, userErr.Message)
	case errors.Is(err, safenet.ErrTooLarge):
		p.fail(ctx, job, msgTooLarge)
	case errors.Is(err, safenet.ErrBadMediaType), errors.Is(err, safenet.ErrBlockedURL), errors.Is(err, ErrNoVideoFile):
		p.fail(ctx, job, msgUnusable)
	case provider.Classify(err) == provider.ClassQuota:
		p.fail(ctx, job, p.noCreditMessage(ctx, job.UserID))
	default:
		var pe *provider.Error
		if errors.As(err, &pe) && !pe.Transient {
			p.fail(ctx, job, msgUnavailable)
			return
		}
		p.retry(ctx, job)
	}
}

// submitFailed handles a failed createTask. Only a definite rejection from KIE
// may be retried; a connection error is ambiguous and could mean the task was created.
func (p *Processor) submitFailed(ctx context.Context, job jobs.Job, err error) {
	var pe *provider.Error
	alerts.Report(ctx, p.Alerts, err, alerts.Context{Source: "video transform", UserID: job.UserID, Resource: job.ID})
	slog.Warn("task submission failed", "job_id", job.ID, "error", err)
	switch {
	case provider.Classify(err) == provider.ClassQuota:
		p.fail(ctx, job, p.noCreditMessage(ctx, job.UserID))
	case !errors.As(err, &pe) || pe.Status == 0:
		p.fail(ctx, job, msgInterrupted)
	case pe.Transient:
		p.retry(ctx, job)
	default:
		p.fail(ctx, job, msgUnavailable)
	}
}

func (p *Processor) retry(ctx context.Context, job jobs.Job) {
	if job.RetryCount+1 >= maxAttempts {
		p.fail(ctx, job, msgUnavailable)
		return
	}
	next := p.now().Add(time.Duration(10<<job.RetryCount) * time.Second)
	p.advance(ctx, job, jobs.Update{Stage: ptr(stagePreparing), RetryDelta: 1, NextRun: &next})
}

func extension(mimeType string) string {
	switch mimeType {
	case "video/quicktime":
		return ".mov"
	case "video/x-matroska":
		return ".mkv"
	}
	return ".mp4"
}

// submitBuilt submits a job another package prepared. Everything before the
// create call is safe to repeat; the call itself follows the same
// recorded-before-spending rule as a transformation.
func (p *Processor) submitBuilt(ctx context.Context, job jobs.Job, build Builder) {
	prepared, err := build(ctx, job)
	if errors.Is(err, ErrNotReady) {
		next := p.now().Add(notReadyDelay)
		p.advance(ctx, job, jobs.Update{NextRun: &next})
		return
	}
	if err != nil {
		p.prepFailed(ctx, job, err)
		return
	}
	if !p.advance(ctx, job, jobs.Update{Stage: ptr(stageSubmitting), Progress: ptr(max(30, progress(job)))}) {
		return
	}
	taskID, err := p.Provider.CreateModelTask(ctx, prepared.Model, prepared.Input, p.CallbackURL)
	if err != nil {
		p.submitFailed(ctx, job, err)
		return
	}
	next := p.now().Add(fastPoll)
	if _, err := p.Jobs.Advance(ctx, job.ID, jobs.Update{ProviderTaskID: &taskID, Stage: ptr(generatingStage(job)), Progress: ptr(max(40, progress(job))), NextRun: &next, Result: withSent(job.Result, prepared.Input)}); err != nil {
		slog.Error("could not record provider task", "job_id", job.ID, "task_id", taskID, "error", err)
	}
}

const resultSent = "sent_prompts"

// withSent keeps the job's result and adds the prompts the model was given,
// so the quality check judges those and not the person's first words.
func withSent(result, input map[string]any) map[string]any {
	var sent []string
	if prompt, ok := input["prompt"].(string); ok && prompt != "" {
		sent = append(sent, prompt)
	}
	if shots, ok := input["multi_prompt"].([]map[string]any); ok {
		for _, shot := range shots {
			if prompt, ok := shot["prompt"].(string); ok {
				sent = append(sent, prompt)
			}
		}
	}
	if len(sent) == 0 {
		return nil
	}
	merged := make(map[string]any, len(result)+1)
	for k, v := range result {
		merged[k] = v
	}
	merged[resultSent] = sent
	return merged
}

// SentPrompts are the prompts the model was given for this job, in order.
func SentPrompts(job jobs.Job) []string { return stringsOf(job.Result[resultSent]) }

// RemakeProblems is what the check found wrong with the first clip, when this
// job is being made again; the builder tells the model to avoid them.
func RemakeProblems(job jobs.Job) []string {
	first, ok := firstOf(job)
	if !ok {
		return nil
	}
	return first.Problems
}

// generatingStage names a remake's generation as the remake, so the person
// sees why their video is being made again.
func generatingStage(job jobs.Job) string {
	if remaking(job) {
		return stageRemaking
	}
	return stageGenerating
}

// progress keeps a remake's bar where the first clip left it instead of
// starting again from nothing.
func progress(job jobs.Job) int {
	if remaking(job) {
		return 40
	}
	return 0
}
