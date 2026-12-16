package blog

import (
	"context"
	"errors"
	"strings"
	"testing"
)

type fakeRepo struct {
	posts map[string]Post
}

func newFakeRepo() *fakeRepo { return &fakeRepo{posts: make(map[string]Post)} }

func (f *fakeRepo) ListPublished(_ context.Context, _, _ int) ([]Post, error) {
	return nil, nil
}

func (f *fakeRepo) GetPublished(_ context.Context, slug string) (Post, error) {
	for _, post := range f.posts {
		if post.Slug == slug && post.Status == StatusPublished {
			return post, nil
		}
	}
	return Post{}, ErrNotFound
}

func (f *fakeRepo) Get(_ context.Context, id string) (Post, error) {
	post, ok := f.posts[id]
	if !ok {
		return Post{}, ErrNotFound
	}
	return post, nil
}

func (f *fakeRepo) ListAll(_ context.Context, _, _ int) ([]Post, error) {
	return nil, nil
}

func (f *fakeRepo) Create(_ context.Context, in Input) (Post, error) {
	for _, post := range f.posts {
		if post.Slug == in.Slug {
			return Post{}, ErrSlugTaken
		}
	}
	post := Post{ID: "post-1", Slug: in.Slug, Title: in.Title, Tags: in.Tags, Status: in.Status}
	f.posts[post.ID] = post
	return post, nil
}

func (f *fakeRepo) Update(_ context.Context, id string, in Input) (Post, error) {
	if _, ok := f.posts[id]; !ok {
		return Post{}, ErrNotFound
	}
	post := Post{ID: id, Slug: in.Slug, Title: in.Title, Status: in.Status}
	f.posts[id] = post
	return post, nil
}

func (f *fakeRepo) UpsertBySlug(_ context.Context, in Input) (Post, bool, error) {
	for id, post := range f.posts {
		if post.Slug == in.Slug {
			post.Title, post.Status = in.Title, in.Status
			f.posts[id] = post
			return post, false, nil
		}
	}
	post := Post{ID: "post-" + in.Slug, Slug: in.Slug, Title: in.Title, Status: in.Status}
	f.posts[post.ID] = post
	return post, true, nil
}

func (f *fakeRepo) Delete(_ context.Context, id string) error {
	if _, ok := f.posts[id]; !ok {
		return ErrNotFound
	}
	delete(f.posts, id)
	return nil
}

func TestCreateValidates(t *testing.T) {
	service := NewService(newFakeRepo())
	for name, in := range map[string]Input{
		"bad slug":   {Slug: "Hello World!", Title: "T"},
		"empty slug": {Slug: "", Title: "T"},
		"no title":   {Slug: "hello", Title: "  "},
		"too many":   {Slug: "hello", Title: "T", Tags: make([]string, 20)},
	} {
		if _, err := service.Create(context.Background(), in); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s: expected invalid, got %v", name, err)
		}
	}
	post, err := service.Create(context.Background(), Input{Slug: "Hello-World", Title: " Hi ", Tags: []string{"a", "a", " "}, Status: "bogus"})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if post.Slug != "hello-world" || post.Title != "Hi" || len(post.Tags) != 1 || post.Status != StatusDraft {
		t.Fatalf("input was not cleaned: %+v", post)
	}
}

func TestCreateRejectsDuplicateSlug(t *testing.T) {
	service := NewService(newFakeRepo())
	in := Input{Slug: "hello", Title: "T"}
	if _, err := service.Create(context.Background(), in); err != nil {
		t.Fatalf("first create: %v", err)
	}
	if _, err := service.Create(context.Background(), in); !errors.Is(err, ErrSlugTaken) {
		t.Fatalf("expected slug taken, got %v", err)
	}
}

func TestGetPublishedRejectsBadSlug(t *testing.T) {
	service := NewService(newFakeRepo())
	if _, err := service.GetPublished(context.Background(), "../etc"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected not found, got %v", err)
	}
}

func TestSlugFromMakesAWebAddressPart(t *testing.T) {
	for in, want := range map[string]string{
		"How to Grow on TikTok!": "how-to-grow-on-tiktok",
		"  --Already-a-slug-- ":  "already-a-slug",
		"Café & AI: 2027":        "caf-ai-2027",
		"!!!":                    "",
	} {
		if got := SlugFrom(in); got != want {
			t.Errorf("SlugFrom(%q) = %q, want %q", in, got, want)
		}
	}
	if got := SlugFrom(strings.Repeat("word ", 60)); len(got) > 120 || strings.HasSuffix(got, "-") || !validSlug(got) {
		t.Errorf("a long title must still make a valid slug, got %q", got)
	}
}

func TestACoverPictureIsAnUploadOrHTTPS(t *testing.T) {
	ok := []string{"", "https://cdn.example/a.png", ImagePath + "0b6c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3.webp"}
	bad := []string{"javascript:alert(1)", "http://plain.example/a.png", "data:image/png;base64,AAAA", ImagePath + "../x.png", "https://a.example/\"><script>"}
	for _, src := range ok {
		if !safeImage(src) {
			t.Errorf("%q should be allowed", src)
		}
	}
	for _, src := range bad {
		in := Input{Slug: "a", Title: "A", FeaturedImage: src}
		if err := clean(&in); !errors.Is(err, ErrInvalid) {
			t.Errorf("%q must be refused, got %v", src, err)
		}
	}
}

func TestPublishPutsAPostLiveAndAResendReplacesIt(t *testing.T) {
	repo := newFakeRepo()
	svc := NewService(repo)
	first, created, err := svc.Publish(context.Background(), Input{Slug: "guide", Title: "Guide", Status: StatusDraft})
	if err != nil || !created || first.Status != StatusPublished {
		t.Fatalf("first: %+v %v %v", first, created, err)
	}
	second, created, err := svc.Publish(context.Background(), Input{Slug: "guide", Title: "Guide v2"})
	if err != nil || created || second.Title != "Guide v2" || len(repo.posts) != 1 {
		t.Fatalf("resend: %+v %v %v posts=%d", second, created, err, len(repo.posts))
	}
}

func TestClipKeepsWholeWords(t *testing.T) {
	if got := Clip("one two three four", 12); got != "one two" {
		t.Errorf("got %q", got)
	}
	if got := Clip("short", 12); got != "short" {
		t.Errorf("got %q", got)
	}
}
