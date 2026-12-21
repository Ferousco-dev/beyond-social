package purge

import (
	"context"
	"testing"
	"time"
)

type copyStore struct {
	memStore
	copies  []Copy
	before  time.Time
	removed []string
}

func (c *copyStore) ExpiredCopies(_ context.Context, before time.Time, _ int) ([]Copy, error) {
	c.before = before
	return c.copies, nil
}

func (c *copyStore) RemoveCopy(_ context.Context, id string) error {
	c.removed = append(c.removed, id)
	return nil
}

func TestCopiesOfLinkedVideosAreDeletedAfterADay(t *testing.T) {
	store := &copyStore{copies: []Copy{{ID: "m1", Path: "u/m1.mp4"}, {ID: "m2", Path: "u/m2.mp4"}}}
	files := &memFiles{}
	now := time.Date(2026, 12, 21, 12, 0, 0, 0, time.UTC)
	if n := New(store, files, "user-media", "avatars").expireCopies(context.Background(), now); n != 2 {
		t.Fatalf("removed %d copies, want 2", n)
	}
	if !store.before.Equal(now.Add(-24 * time.Hour)) {
		t.Fatalf("copies older than %v were asked for, want a day before %v", store.before, now)
	}
	if len(files.deleted) != 2 || files.deleted[0] != "user-media/u/m1.mp4" || len(store.removed) != 2 {
		t.Fatalf("files=%v rows=%v", files.deleted, store.removed)
	}
}

func TestACopyWhoseFileCannotBeDeletedIsKeptAndTriedAgain(t *testing.T) {
	store := &copyStore{copies: []Copy{{ID: "m1", Path: "u/m1.mp4"}, {ID: "m2", Path: "u/m2.mp4"}}}
	files := &memFiles{failOn: "u/m1.mp4"}
	New(store, files, "user-media", "avatars").expireCopies(context.Background(), time.Now())
	if len(store.removed) != 1 || store.removed[0] != "m2" {
		t.Fatalf("rows removed = %v, want only m2", store.removed)
	}
}

func TestTheScheduledPassDeletesExpiredCopies(t *testing.T) {
	store := &copyStore{copies: []Copy{{ID: "m1", Path: "u/m1.mp4"}}}
	New(store, &memFiles{}, "m", "f").once(context.Background())
	if len(store.removed) != 1 {
		t.Fatalf("the scheduled pass removed %v", store.removed)
	}
}
