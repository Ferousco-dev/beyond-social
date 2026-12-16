package database

import (
	"context"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/publish"
	"github.com/Ferousco-dev/beyond-social/server/internal/social"
	"github.com/google/uuid"
)

func TestWeekIdeasLearnFromOwnVideosAndBestPostsOnly(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	history := NewWeekPlanHistory(pool)
	posts := NewPostStore(pool)
	metrics := NewMetricsStore(pool)
	owner, stranger := uuid.NewString(), uuid.NewString()
	for _, id := range []string{owner, stranger} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "P"); err != nil {
			t.Fatal(err)
		}
	}
	finished := func(user, jobType, input string, ago time.Duration) {
		t.Helper()
		if _, err := pool.Exec(ctx, `insert into public.jobs (user_id, job_type, status, input, result, completed_at)
			values ($1, $2, 'completed', $3::jsonb, '{"video_url":"https://cdn.example/v.mp4"}', now() - $4::interval)`,
			user, jobType, input, ago.String()); err != nil {
			t.Fatalf("seed job: %v", err)
		}
	}
	finished(owner, "video_generate", `{"scenes":[{"prompt":"Serum poured on a wrist","seconds":5}]}`, 3*time.Hour)
	finished(owner, "video_transform", `{"prompt":"Make the shop sign glow"}`, 2*time.Hour)
	finished(owner, "video_generate", `{"scenes":[{"prompt":"serum  poured on a wrist","seconds":5}]}`, time.Hour)
	finished(stranger, "video_generate", `{"scenes":[{"prompt":"Someone else's idea","seconds":5}]}`, time.Minute)

	publishWith := func(user, title string, views, likes int64) {
		t.Helper()
		post, _, err := posts.Create(ctx, publish.Post{UserID: user, Platform: social.YouTube, Title: title, Visibility: "public", SourceURL: "https://cdn.example/v.mp4", ScheduledAt: time.Now().Add(time.Hour)}, "")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := posts.Advance(ctx, post.ID, publish.Update{Status: publish.StatusPublished, ExternalID: uuid.NewString()}); err != nil {
			t.Fatal(err)
		}
		if _, err := metrics.Insert(ctx, user, post.ID, views, likes, 0, 0); err != nil {
			t.Fatal(err)
		}
	}
	publishWith(owner, "Quiet one", 40, 2)
	publishWith(owner, "Big one", 9000, 300)
	publishWith(stranger, "Not theirs", 1_000_000, 1)

	made, posted, err := history.Recent(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	if len(made) != 2 || made[0] != "serum poured on a wrist" || made[1] != "Make the shop sign glow" {
		t.Fatalf("made must be the owner's own words, newest first, each once: %q", made)
	}
	if len(posted) != 2 || posted[0].Title != "Big one" || posted[0].Views != 9000 || posted[1].Title != "Quiet one" {
		t.Fatalf("posted must be the owner's posts, most viewed first: %+v", posted)
	}

	fresh := uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(ctx, fresh, "f@example.com", "F"); err != nil {
		t.Fatal(err)
	}
	made, posted, err = history.Recent(ctx, fresh)
	if err != nil || len(made) != 0 || len(posted) != 0 {
		t.Fatalf("a new person has no history: %q %+v %v", made, posted, err)
	}
}
