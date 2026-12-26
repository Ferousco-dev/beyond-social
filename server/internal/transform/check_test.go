package transform

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
)

var faulty = Verdict{Broken: true, Score: 3, Problems: []string{"six fingers on the left hand at 2 s"}}

// finishWith submits the job and reports the provider's clip as done.
func (r *rig) finishWith(job jobs.Job, url string) jobs.Job {
	r.t.Helper()
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	r.provider.task = kie.Task{State: kie.StateSuccess, ResultURLs: []string{url}}
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	return r.jobs.get(job.ID)
}

func TestNobodyWaitsForTheCheckAndAFaultNeverMakesASecondClip(t *testing.T) {
	r := newRig(t)
	watching := make(chan struct{})
	var sent []string
	r.proc.Checks = map[string]Checker{JobType: func(_ context.Context, job jobs.Job, _ string) (Verdict, error) {
		<-watching
		sent = SentPrompts(job)
		return faulty, nil
	}}
	var kept []string
	r.proc.SaveFaults = func(_ context.Context, _ string, problems []string) error {
		kept = problems
		return nil
	}
	r.proc.Builders = map[string]Builder{JobType: func(context.Context, jobs.Job) (Prepared, error) {
		return Prepared{Model: "m", Input: map[string]any{"prompt": "She waves"}}, nil
	}}

	got := r.finishWith(r.queued(), "https://cdn.kie/clip.mp4")
	if got.Status != jobs.StatusCompleted || got.Result["video_url"] != "https://cdn.kie/clip.mp4" {
		t.Fatalf("the clip is handed over while it is still being checked: %+v", got)
	}
	close(watching)
	r.proc.checking.Wait()
	if len(kept) != 1 || kept[0] != faulty.Problems[0] || len(sent) != 1 || sent[0] != "She waves" {
		t.Fatalf("the check judges what the model was sent and its faults are kept: %v %v", kept, sent)
	}
	if r.provider.creates != 1 || r.jobs.get(got.ID).Status != jobs.StatusCompleted {
		t.Fatalf("made %d times; a fault never pays the provider twice", r.provider.creates)
	}
}

func TestAGoodOrUncheckableClipHasNoFaultsKept(t *testing.T) {
	for name, check := range map[string]Checker{
		"good": func(context.Context, jobs.Job, string) (Verdict, error) { return Verdict{Score: 9}, nil },
		"uncheckable": func(context.Context, jobs.Job, string) (Verdict, error) {
			return faulty, errors.New("model unavailable")
		},
	} {
		r := newRig(t)
		r.proc.Checks = map[string]Checker{JobType: check}
		r.proc.SaveFaults = func(context.Context, string, []string) error {
			t.Errorf("%s: nothing should be kept", name)
			return nil
		}
		got := r.finishWith(r.queued(), "https://cdn.kie/out.mp4")
		r.proc.checking.Wait()
		if got.Status != jobs.StatusCompleted || r.provider.creates != 1 {
			t.Fatalf("%s: %+v", name, got)
		}
	}
}

func TestAClipCaughtBeingMadeASecondTimeKeepsItsFirst(t *testing.T) {
	r := newRig(t)
	job := r.queued()
	r.proc.Handle(ctx, job)
	old := remakePrefix + "task_1"
	if _, err := r.service.Advance(ctx, job.ID, jobs.Update{ProviderTaskID: &old, Result: map[string]any{"remake": map[string]any{"first_url": "https://cdn.kie/first.mp4"}}}); err != nil {
		t.Fatal(err)
	}
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	if got := r.jobs.get(job.ID); got.Status != jobs.StatusCompleted || got.Result["video_url"] != "https://cdn.kie/first.mp4" || r.provider.creates != 1 {
		t.Fatalf("the clip already paid for is delivered: creates=%d %+v", r.provider.creates, got)
	}
}

func TestACallbackForACheckedClipLeavesDeliveryToOneWorker(t *testing.T) {
	r := newRig(t)
	r.proc.Checks = map[string]Checker{JobType: func(context.Context, jobs.Job, string) (Verdict, error) { return Verdict{Score: 9}, nil }}
	job := r.queued()
	r.proc.Handle(ctx, job)
	r.provider.task = kie.Task{State: kie.StateSuccess, ResultURLs: []string{"https://cdn.kie/out.mp4"}}
	r.proc.Reconcile(ctx, "task_1")
	if got := r.jobs.get(job.ID); got.Status.Terminal() || got.NextRunAt == nil || got.NextRunAt.After(time.Now().Add(time.Second)) {
		t.Fatalf("the callback only makes the job due now: %+v", got)
	}
	held := time.Now().Add(Lease)
	r.proc.advance(ctx, job, jobs.Update{NextRun: &held})
	r.proc.Reconcile(ctx, "task_1")
	if got := r.jobs.get(job.ID); !got.NextRunAt.Equal(held) {
		t.Fatalf("a callback must not take a job from the worker holding it: %v", got.NextRunAt)
	}
}

func TestABuilderThatIsNotReadyIsLookedAtAgainWithoutCountingAFailure(t *testing.T) {
	r := newRig(t)
	r.proc.Builders = map[string]Builder{JobType: func(context.Context, jobs.Job) (Prepared, error) { return Prepared{}, ErrNotReady }}
	job := r.queued()
	for range maxAttempts + 2 {
		r.proc.Handle(ctx, r.jobs.get(job.ID))
	}
	got := r.jobs.get(job.ID)
	if got.Status != jobs.StatusRunning || got.RetryCount != 0 || r.provider.creates != 0 || got.NextRunAt == nil {
		t.Fatalf("waiting on a hero photo is not a failure: %+v", got)
	}
}
