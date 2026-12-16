package transform

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
)

// verdicts answers the check in order, one verdict per clip watched.
type verdicts struct {
	answers []Verdict
	err     error
	watched []string
}

func (v *verdicts) check(_ context.Context, _ jobs.Job, url string) (Verdict, error) {
	v.watched = append(v.watched, url)
	if v.err != nil {
		return Verdict{}, v.err
	}
	answer := v.answers[0]
	v.answers = v.answers[1:]
	return answer, nil
}

var broken = Verdict{Broken: true, Score: 3, Problems: []string{"six fingers on the left hand at 2 s"}}

// finishWith submits the job and reports the provider's clip as done.
func (r *rig) finishWith(job jobs.Job, url string) jobs.Job {
	r.t.Helper()
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	r.provider.task = kie.Task{State: kie.StateSuccess, ResultURLs: []string{url}}
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	return r.jobs.get(job.ID)
}

func quality(j jobs.Job) map[string]any {
	q, _ := j.Result[jobs.ResultQuality].(map[string]any)
	return q
}

func TestAGoodClipIsDeliveredAsItIs(t *testing.T) {
	r := newRig(t)
	check := &verdicts{answers: []Verdict{{Score: 9}}}
	r.proc.Checks = map[string]Checker{JobType: check.check}

	got := r.finishWith(r.queued(), "https://cdn.kie/good.mp4")
	if got.Status != jobs.StatusCompleted || got.Result["video_url"] != "https://cdn.kie/good.mp4" || quality(got) != nil {
		t.Fatalf("a clip that passes is delivered with nothing to say: %+v", got)
	}
	if r.provider.creates != 1 {
		t.Fatalf("made %d times, want once", r.provider.creates)
	}
}

func TestABrokenClipIsMadeAgainOnceAtOurCost(t *testing.T) {
	r := newRig(t)
	check := &verdicts{answers: []Verdict{broken, {Score: 8}}}
	r.proc.Checks = map[string]Checker{JobType: check.check}
	job := r.queued()

	got := r.finishWith(job, "https://cdn.kie/first.mp4")
	if got.Status != jobs.StatusRunning || got.Stage != stageRemaking || !remaking(got) {
		t.Fatalf("a broken clip starts a remake instead of finishing: %+v", got)
	}

	got = r.finishWith(job, "https://cdn.kie/second.mp4")
	if r.provider.creates != 2 {
		t.Fatalf("made %d times, want twice", r.provider.creates)
	}
	q := quality(got)
	if got.Status != jobs.StatusCompleted || got.Result["video_url"] != "https://cdn.kie/second.mp4" || q["remade"] != true || q["refunded"] != false {
		t.Fatalf("the good remake is delivered and charged as normal: %+v", got)
	}
	if got.QualityRefunded() || !got.QualityRemade() {
		t.Fatal("a good remake is kept, not refunded, and counted as made twice")
	}
}

func TestWhenBothClipsAreBrokenTheBetterIsKeptAndRefunded(t *testing.T) {
	r := newRig(t)
	worse := Verdict{Broken: true, Score: 2, Problems: []string{"the face changes at 4 s"}}
	check := &verdicts{answers: []Verdict{broken, worse}}
	r.proc.Checks = map[string]Checker{JobType: check.check}
	job := r.queued()

	r.finishWith(job, "https://cdn.kie/first.mp4")
	got := r.finishWith(job, "https://cdn.kie/second.mp4")
	if got.Status != jobs.StatusCompleted || got.Result["video_url"] != "https://cdn.kie/first.mp4" {
		t.Fatalf("the first clip scored better and is the one delivered: %+v", got)
	}
	if !got.QualityRefunded() || r.provider.creates != 2 {
		t.Fatalf("refunded %v after %d makes; want refunded after exactly two", got.QualityRefunded(), r.provider.creates)
	}
}

func TestARemakeThatCannotBeMadeDeliversTheFirstRefunded(t *testing.T) {
	r := newRig(t)
	check := &verdicts{answers: []Verdict{broken}}
	r.proc.Checks = map[string]Checker{JobType: check.check}
	job := r.queued()
	r.finishWith(job, "https://cdn.kie/first.mp4")

	r.provider.task = kie.Task{State: kie.StateFailed}
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	got := r.jobs.get(job.ID)
	if got.Status != jobs.StatusCompleted || got.Result["video_url"] != "https://cdn.kie/first.mp4" || !got.QualityRefunded() {
		t.Fatalf("a failed remake must not lose the first clip: %+v", got)
	}
}

func TestACrashMidRemakeNeverSubmitsTwice(t *testing.T) {
	r := newRig(t)
	check := &verdicts{answers: []Verdict{broken}}
	r.proc.Checks = map[string]Checker{JobType: check.check}
	job := r.queued()
	r.finishWith(job, "https://cdn.kie/first.mp4")

	interrupted := r.jobs.get(job.ID)
	if _, err := r.service.Advance(ctx, job.ID, jobs.Update{Stage: ptr(stageSubmitting)}); err != nil {
		t.Fatal(err)
	}
	interrupted.Stage = stageSubmitting
	r.proc.Handle(ctx, interrupted)
	got := r.jobs.get(job.ID)
	if r.provider.creates != 1 || got.Status != jobs.StatusCompleted || got.Result["video_url"] != "https://cdn.kie/first.mp4" || !got.QualityRefunded() {
		t.Fatalf("an ambiguous remake submit is not repeated; the first clip is delivered refunded: creates=%d %+v", r.provider.creates, got)
	}
}

func TestAClipThatCannotBeCheckedIsDelivered(t *testing.T) {
	r := newRig(t)
	check := &verdicts{err: errors.New("model unavailable")}
	r.proc.Checks = map[string]Checker{JobType: check.check}

	got := r.finishWith(r.queued(), "https://cdn.kie/out.mp4")
	if got.Status != jobs.StatusCompleted || got.Result["video_url"] != "https://cdn.kie/out.mp4" || r.provider.creates != 1 {
		t.Fatalf("a check that fails must not hold up or remake the clip: %+v", got)
	}
}

func TestACallbackForACheckedClipOnlyMakesTheJobDue(t *testing.T) {
	r := newRig(t)
	check := &verdicts{answers: []Verdict{{Score: 9}}}
	r.proc.Checks = map[string]Checker{JobType: check.check}
	job := r.queued()
	r.proc.Handle(ctx, job)
	r.provider.task = kie.Task{State: kie.StateSuccess, ResultURLs: []string{"https://cdn.kie/out.mp4"}}

	r.proc.Reconcile(ctx, "task_1")
	got := r.jobs.get(job.ID)
	if got.Status != jobs.StatusRunning || len(check.watched) != 0 || got.NextRunAt == nil || got.NextRunAt.After(time.Now()) {
		t.Fatalf("the callback must leave the check to the worker and make the job due now: watched=%v %+v", check.watched, got)
	}
	r.proc.Handle(ctx, got)
	if got := r.jobs.get(job.ID); got.Status != jobs.StatusCompleted || len(check.watched) != 1 {
		t.Fatalf("the worker checks once and completes: watched=%v %+v", check.watched, got)
	}
}

func TestARemakeGetsTheFullTimeLimitAgain(t *testing.T) {
	r := newRig(t)
	check := &verdicts{answers: []Verdict{broken, {Score: 8}}}
	r.proc.Checks = map[string]Checker{JobType: check.check}
	job := r.queued()
	r.proc.Handle(ctx, job)
	late := time.Now().Add(maxJobAge - time.Minute)
	r.proc.Now = func() time.Time { return late }
	r.provider.task = kie.Task{State: kie.StateSuccess, ResultURLs: []string{"https://cdn.kie/first.mp4"}}
	r.proc.Handle(ctx, r.jobs.get(job.ID))

	r.proc.Now = func() time.Time { return late.Add(10 * time.Minute) }
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	got := r.jobs.get(job.ID)
	if got.Status != jobs.StatusRunning || r.provider.creates != 2 || got.Stage != stageRemaking || got.Progress < 40 {
		t.Fatalf("a remake started near the limit is still made, its bar kept, not cut short: creates=%d %+v", r.provider.creates, got)
	}
}

func TestAFirstClipKeptAfterAFailedRemakeIsNotCountedAsMadeTwice(t *testing.T) {
	r := newRig(t)
	check := &verdicts{answers: []Verdict{broken}}
	r.proc.Checks = map[string]Checker{JobType: check.check}
	job := r.queued()
	r.finishWith(job, "https://cdn.kie/first.mp4")
	r.provider.task = kie.Task{State: kie.StateFailed}
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	r.proc.Handle(ctx, r.jobs.get(job.ID))
	if got := r.jobs.get(job.ID); got.QualityRemade() || !got.QualityRefunded() {
		t.Fatalf("a failed remake costs nothing at KIE and must not say it was made twice: %+v", got.Result)
	}
}

func TestACallbackDuringACheckDoesNotHandTheJobToASecondWorker(t *testing.T) {
	r := newRig(t)
	job := r.queued()
	r.proc.Handle(ctx, job)
	r.provider.task = kie.Task{State: kie.StateSuccess, ResultURLs: []string{"https://cdn.kie/out.mp4"}}
	var heldUntil *time.Time
	r.proc.Checks = map[string]Checker{JobType: func(ctx context.Context, j jobs.Job, _ string) (Verdict, error) {
		r.proc.Reconcile(ctx, "task_1")
		heldUntil = r.jobs.get(j.ID).NextRunAt
		return Verdict{Score: 9}, nil
	}}

	r.proc.Handle(ctx, r.jobs.get(job.ID))
	if heldUntil == nil || time.Until(*heldUntil) < Lease {
		t.Fatalf("a callback during the check must leave the worker's lease in place, next run %v", heldUntil)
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

func TestTheCheckSeesWhatWasSentAndARemakeIsToldWhatWentWrong(t *testing.T) {
	r := newRig(t)
	var built []jobs.Job
	r.proc.Builders = map[string]Builder{JobType: func(_ context.Context, job jobs.Job) (Prepared, error) {
		built = append(built, job)
		return Prepared{Model: "kling-3.0/video", Input: map[string]any{"prompt": "A woman lifts a cake, soft window light from the left"}}, nil
	}}
	var checked []jobs.Job
	check := &verdicts{answers: []Verdict{broken, {Score: 8}}}
	r.proc.Checks = map[string]Checker{JobType: func(c context.Context, job jobs.Job, url string) (Verdict, error) {
		checked = append(checked, job)
		return check.check(c, job, url)
	}}
	job := r.queued()

	r.finishWith(job, "https://cdn.kie/first.mp4")
	r.finishWith(job, "https://cdn.kie/second.mp4")
	if len(checked) != 2 || len(SentPrompts(checked[0])) != 1 || SentPrompts(checked[0])[0] != "A woman lifts a cake, soft window light from the left" {
		t.Fatalf("the check judges the prompt the model was given: %+v", checked)
	}
	if len(built) != 2 || len(RemakeProblems(built[0])) != 0 {
		t.Fatalf("built %d times; a first try has nothing to avoid", len(built))
	}
	if got := RemakeProblems(built[1]); len(got) != 1 || got[0] != broken.Problems[0] {
		t.Fatalf("a remake is told what went wrong the first time, got %v", got)
	}
	if _, again := firstOf(checked[1]); !again {
		t.Fatal("saving what was sent must not lose the remake record")
	}
}
