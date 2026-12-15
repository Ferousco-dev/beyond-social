package database

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/longvideo"
	"github.com/google/uuid"
)

func TestLongVideosAreOwnedLeasedOnceAndNeverReopened(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewLongVideoStore(pool)
	alice, bob := uuid.NewString(), uuid.NewString()
	for _, id := range []string{alice, bob} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "U"); err != nil {
			t.Fatal(err)
		}
	}
	project, err := NewEditorStore(pool).Create(ctx, alice, "House tour", json.RawMessage(`{"tracks":[]}`))
	if err != nil {
		t.Fatal(err)
	}
	video := longvideo.Video{UserID: alice, ProjectID: project.ID, State: longvideo.StateRunning, AspectRatio: "9:16",
		Parts: []longvideo.Part{{Key: uuid.NewString(), Prompt: "Kitchen", Seconds: 5, State: longvideo.PartPending}}}

	created, isNew, err := store.Create(ctx, video, "key-1")
	if err != nil || !isNew {
		t.Fatalf("create: %v", err)
	}
	again, isNew, err := store.Create(ctx, video, "key-1")
	if err != nil || isNew || again.ID != created.ID {
		t.Fatalf("a repeated request made a second video: %v", err)
	}
	stolen := video
	stolen.UserID = bob
	if _, _, err := store.Create(ctx, stolen, "key-2"); !errors.Is(err, longvideo.ErrNotFound) {
		t.Fatalf("a long video was started on someone else's project: %v", err)
	}
	if _, err := store.Get(ctx, bob, created.ID); !errors.Is(err, longvideo.ErrNotFound) {
		t.Fatalf("a stranger read it: %v", err)
	}

	if err := store.Save(ctx, created, 0); err != nil {
		t.Fatal(err)
	}
	first, err := store.Claim(ctx, 10, time.Minute)
	if err != nil || len(first) != 1 || first[0].ID != created.ID {
		t.Fatalf("claim: %d videos, %v", len(first), err)
	}
	second, err := store.Claim(ctx, 10, time.Minute)
	if err != nil || len(second) != 0 {
		t.Fatalf("a leased video was claimed twice: %d", len(second))
	}

	done := first[0]
	done.State, done.Parts[0].State, done.Parts[0].MediaID = longvideo.StateCompleted, longvideo.PartCompleted, uuid.NewString()
	if err := store.Save(ctx, done, 0); err != nil {
		t.Fatal(err)
	}
	late := first[0]
	late.State = longvideo.StateRunning
	if err := store.Save(ctx, late, 0); err != nil {
		t.Fatal(err)
	}
	got, err := store.Get(ctx, alice, created.ID)
	if err != nil || got.State != longvideo.StateCompleted || got.Parts[0].MediaID == "" {
		t.Fatalf("a late step reopened a finished video: %s %v", got.State, err)
	}
	if claimed, _ := store.Claim(ctx, 10, time.Minute); len(claimed) != 0 {
		t.Fatal("a finished video was claimed")
	}

	recent, err := store.Recent(ctx, alice, time.Now().Add(-time.Hour), 20)
	if err != nil || len(recent) != 1 || recent[0].CompletedAt.IsZero() {
		t.Fatalf("a video finished just now is not in the recent list: %d %v", len(recent), err)
	}
	if old, _ := store.Recent(ctx, alice, time.Now().Add(time.Hour), 20); len(old) != 0 {
		t.Fatal("a video finished before the window is still listed")
	}
	if theirs, _ := store.Recent(ctx, bob, time.Now().Add(-time.Hour), 20); len(theirs) != 0 {
		t.Fatal("someone else's video is in the list")
	}
}
