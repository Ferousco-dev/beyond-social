package database

import (
	"context"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/analysis"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/google/uuid"
)

func TestTheCleanUpLooksForTheJobThatCopiesLinkedVideos(t *testing.T) {
	if fetchJobType != analysis.FetchJobType {
		t.Fatalf("clean-up looks for %q jobs, but copies are made by %q", fetchJobType, analysis.FetchJobType)
	}
}

func TestOnlyOldCopiesOfLinkedVideosExpire(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	jobsStore, mediaStore, purgeStore := NewJobStore(pool), NewMediaStore(pool), NewPurgeStore(pool)
	owner := uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(ctx, owner, owner+"@example.com", "P"); err != nil {
		t.Fatal(err)
	}

	store := func(jobType string, age time.Duration) string {
		job := newJob(t, jobsStore, owner, jobType)
		item, err := mediaStore.Create(ctx, media.Item{ID: uuid.NewString(), UserID: owner, Kind: media.KindVideo, Name: "v", MIME: "video/mp4", Size: 1024, Path: owner + "/" + job.ID + ".mp4", SourceJobID: job.ID})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `update public.media set created_at = now() - $2::interval where id = $1`, item.ID, age.String()); err != nil {
			t.Fatal(err)
		}
		return item.ID
	}
	oldCopy := store(fetchJobType, 25*time.Hour)
	store(fetchJobType, time.Hour)
	store("video_generation", 48*time.Hour)

	expired, err := purgeStore.ExpiredCopies(ctx, time.Now().Add(-24*time.Hour), 10)
	if err != nil || len(expired) != 1 || expired[0].ID != oldCopy {
		t.Fatalf("expired = %+v, %v; want only the day-old copy", expired, err)
	}
	if err := purgeStore.RemoveCopy(ctx, oldCopy); err != nil {
		t.Fatal(err)
	}
	if left, _ := purgeStore.ExpiredCopies(ctx, time.Now().Add(-24*time.Hour), 10); len(left) != 0 {
		t.Fatalf("a removed copy was listed again: %+v", left)
	}
}
