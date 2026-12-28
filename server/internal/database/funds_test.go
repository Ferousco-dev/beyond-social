package database

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/longvideo"
	"github.com/google/uuid"
)

func TestOnlyPartsNotYetStartedAreStillToBePaidFor(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	alice, bob := uuid.NewString(), uuid.NewString()
	for _, id := range []string{alice, bob} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "U"); err != nil {
			t.Fatal(err)
		}
	}
	project, err := NewEditorStore(pool).Create(ctx, alice, "Tour", json.RawMessage(`{"tracks":[]}`))
	if err != nil {
		t.Fatal(err)
	}
	store := NewFundsStore(pool)
	before, err := store.Waiting(ctx, "")
	if err != nil {
		t.Fatal(err)
	}
	video, _, err := NewLongVideoStore(pool).Create(ctx, longvideo.Video{UserID: alice, ProjectID: project.ID, State: longvideo.StateRunning, AspectRatio: "9:16", Sound: true,
		Parts: []longvideo.Part{
			{Seconds: 5, State: longvideo.PartRunning, JobID: "j"},
			{Seconds: 6, State: longvideo.PartPending, Talk: true, Spoken: true},
			{Seconds: 4, State: longvideo.PartPending, Talk: true},
			{Seconds: 9, State: longvideo.PartCompleted, MediaID: "m"},
		}}, uuid.NewString())
	if err != nil {
		t.Fatal(err)
	}
	after, err := store.Waiting(ctx, "")
	if err != nil {
		t.Fatal(err)
	}
	clips, talks := 0, 0
	for _, n := range after {
		clips, talks = clips+n.ClipSeconds, talks+n.TalkSeconds
	}
	for _, n := range before {
		clips, talks = clips-n.ClipSeconds, talks-n.TalkSeconds
	}
	if clips != 6 || talks != 4 {
		t.Fatalf("%d clip and %d talking seconds are waiting, want 6 and 4", clips, talks)
	}
	if own, err := store.Waiting(ctx, video.ID); err != nil || len(own) != len(before) {
		t.Fatalf("a video was counted against itself: %+v %v", own, err)
	}

	job, err := jobs.NewJob(alice, "video_generate", map[string]any{})
	if err != nil {
		t.Fatal(err)
	}
	job.IdempotencyKey = uuid.NewString()
	saved, _, err := NewJobStore(pool).Create(ctx, job)
	if err != nil {
		t.Fatal(err)
	}
	keys := []string{uuid.NewString(), job.IdempotencyKey}
	if ok, err := store.Started(ctx, alice, keys); err != nil || !ok {
		t.Fatalf("a queued part was not seen: %v", err)
	}
	if ok, _ := store.Started(ctx, bob, keys); ok {
		t.Fatal("someone else's part was seen")
	}
	if _, err := NewJobStore(pool).Advance(ctx, saved.ID, jobs.Update{Status: jobs.StatusFailed, Error: "no"}); err != nil {
		t.Fatal(err)
	}
	if ok, _ := store.Started(ctx, alice, keys); ok {
		t.Fatal("a failed part counted as begun")
	}
}
