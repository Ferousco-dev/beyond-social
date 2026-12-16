package database

import (
	"errors"
	"fmt"
	"sync"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/blog"
)

func TestBlogPostsRoundTrip(t *testing.T) {
	pool := testPool(t)
	ctx := t.Context()
	store := NewBlogStore(pool)

	draft, err := store.Create(ctx, blog.Input{Slug: "hello-world", Title: "Hello", Excerpt: "E", Content: "Body", Category: "Notes", Tags: []string{"a"}, SEOTitle: "SEO", SEODescription: "Desc", Status: blog.StatusDraft})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if draft.Status != blog.StatusDraft || draft.PublishedAt != nil {
		t.Fatalf("draft should be unpublished: %+v", draft)
	}

	// Drafts stay invisible on the public reads.
	if _, err := store.GetPublished(ctx, "hello-world"); err == nil {
		t.Fatal("draft must not be publicly readable")
	}
	published, err := store.ListPublished(ctx, 10, 0)
	if err != nil || len(published) != 0 {
		t.Fatalf("no published posts expected: %v %d", err, len(published))
	}

	updated, err := store.Update(ctx, draft.ID, blog.Input{Slug: "hello-world", Title: "Hello!", Tags: []string{"a"}, Status: blog.StatusPublished})
	if err != nil {
		t.Fatalf("publish: %v", err)
	}
	if updated.PublishedAt == nil {
		t.Fatal("publishing should stamp published_at")
	}
	got, err := store.GetPublished(ctx, "hello-world")
	if err != nil || got.Title != "Hello!" {
		t.Fatalf("public read after publish: %v %+v", err, got)
	}

	if _, err := store.Create(ctx, blog.Input{Slug: "hello-world", Title: "Dupe"}); err == nil {
		t.Fatal("duplicate slug must fail")
	}

	if err := store.Delete(ctx, draft.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if _, err := store.Get(ctx, draft.ID); err == nil {
		t.Fatal("deleted post must be gone")
	}
}

func TestAResentArticleStaysOnePost(t *testing.T) {
	pool := testPool(t)
	ctx := t.Context()
	store := NewBlogStore(pool)

	first, created, err := store.UpsertBySlug(ctx, blog.Input{Slug: "grow", Title: "Grow", Content: "v1", Tags: []string{}})
	if err != nil || !created || first.Status != blog.StatusPublished || first.PublishedAt == nil {
		t.Fatalf("first delivery: %+v %v %v", first, created, err)
	}

	var wg sync.WaitGroup
	errs := make(chan error, 20)
	for i := range 20 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _, err := store.UpsertBySlug(ctx, blog.Input{Slug: "grow", Title: fmt.Sprintf("Grow %d", i), Content: "v2", Tags: []string{}})
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("a resend failed: %v", err)
		}
	}

	all, err := store.ListAll(ctx, 50, 0)
	if err != nil || len(all) != 1 {
		t.Fatalf("20 resends at once must leave one post, got %d (%v)", len(all), err)
	}
	if all[0].Content != "v2" || !all[0].PublishedAt.Equal(*first.PublishedAt) {
		t.Fatalf("a resend replaces the words and keeps the first published date: %+v", all[0])
	}
}

func TestAnOutsideArticleNeverReplacesAnAdminsPost(t *testing.T) {
	pool := testPool(t)
	ctx := t.Context()
	store := NewBlogStore(pool)
	mine, err := store.Create(ctx, blog.Input{Slug: "my-draft", Title: "Mine", Content: "written by hand", Status: blog.StatusDraft, Tags: []string{}})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := store.UpsertBySlug(ctx, blog.Input{Slug: "my-draft", Title: "Theirs", Content: "from the tool", Tags: []string{}}); !errors.Is(err, blog.ErrSlugTaken) {
		t.Fatalf("an admin's slug is taken, got %v", err)
	}
	kept, err := store.Get(ctx, mine.ID)
	if err != nil || kept.Content != "written by hand" || kept.Status != blog.StatusDraft {
		t.Fatalf("the admin's draft is untouched: %+v %v", kept, err)
	}
}
