package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/blog"
)

const blogKey = "blg-secret-key-1234"

type fakeBlogImages struct{ missing bool }

func (fakeBlogImages) SignedUploadToken(_ context.Context, _, path string) (string, error) {
	return "token-for-" + path, nil
}

func (f fakeBlogImages) SignedURL(_ context.Context, _, path string, _ time.Duration) (string, error) {
	if f.missing {
		return "", errors.New("object not found")
	}
	return "https://files.example/" + path + "?sig=1", nil
}

func outsideHarness(t *testing.T, svc *fakeBlogService, key string) *harness {
	t.Helper()
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.Blog, h.deps.AppURL, h.deps.BlogImages = svc, "https://app.example", fakeBlogImages{}
	h.deps.BlogWebhookSecret = func(context.Context) string { return key }
	h.rebuild()
	return h
}

const article = `{"id":7,"title":"How to grow on TikTok","slug":"How to Grow on TikTok!","metaDescription":"A short guide.",
	"content_html":"<p>ignored</p>","content_markdown":"<script>alert(1)</script>## Start\n\nPost every day.",
	"heroImageUrl":"https://cdn.example/hero.png","keywords":"tiktok growth","status":"published","published":true,"future":"field"}`

func TestAnOutsideToolPublishesWithItsKeyOnly(t *testing.T) {
	svc := &fakeBlogService{}
	h := outsideHarness(t, svc, blogKey)

	for name, res := range map[string]*httptest.ResponseRecorder{
		"no key":    h.post("/api/v1/callbacks/blog", "", article),
		"wrong key": h.post("/api/v1/callbacks/blog", "not-the-key", article),
		"near key":  h.post("/api/v1/callbacks/blog", blogKey+"x", article),
	} {
		if res.Code != http.StatusUnauthorized || !strings.Contains(res.Body.String(), `"success":false`) {
			t.Errorf("%s: got %d %s", name, res.Code, res.Body)
		}
	}
	if len(svc.posts) != 0 {
		t.Fatalf("a refused call must not publish: %+v", svc.posts)
	}

	res := h.post("/api/v1/callbacks/blog", blogKey, article)
	var reply struct {
		Success bool   `json:"success"`
		Link    string `json:"link"`
	}
	_ = json.Unmarshal(res.Body.Bytes(), &reply)
	if res.Code != http.StatusOK || !reply.Success || reply.Link != "https://app.example/blog/how-to-grow-on-tiktok" {
		t.Fatalf("publish: %d %s", res.Code, res.Body)
	}
	post := svc.posts[0]
	if strings.Contains(post.Content, "script") || !strings.HasPrefix(post.Content, "## Start") {
		t.Fatalf("stray HTML must be dropped, Markdown kept: %q", post.Content)
	}
	if post.FeaturedImage != "https://cdn.example/hero.png" || len(post.Tags) != 1 || post.Tags[0] != "tiktok growth" {
		t.Fatalf("cover and keyword: %+v", post)
	}

	byHeader := h.post("/api/v1/callbacks/blog", "", article, "X-API-Key", blogKey)
	if byHeader.Code != http.StatusOK || len(svc.posts) != 1 {
		t.Fatalf("a resend by X-API-Key must replace the post, not add one: %d posts, %s", len(svc.posts), byHeader.Body)
	}
}

func TestOutsidePublishingIsOffUntilAKeyIsSaved(t *testing.T) {
	h := outsideHarness(t, &fakeBlogService{}, "")
	if res := h.post("/api/v1/callbacks/blog", "", article); res.Code != http.StatusServiceUnavailable {
		t.Fatalf("with no key saved nobody may publish, got %d", res.Code)
	}
}

func TestAnOutsideArticleNeedsContent(t *testing.T) {
	h := outsideHarness(t, &fakeBlogService{}, blogKey)
	for name, body := range map[string]string{
		"not json":   `{`,
		"no content": `{"title":"T","slug":"t","content_markdown":"   "}`,
	} {
		if res := h.post("/api/v1/callbacks/blog", blogKey, body); res.Code != http.StatusBadRequest || !strings.Contains(res.Body.String(), `"success":false`) {
			t.Errorf("%s: got %d %s", name, res.Code, res.Body)
		}
	}
}

func TestAnOutsideArticleDropsAnUnsafeCover(t *testing.T) {
	in := outsideArticle{Title: "T", ContentMarkdown: "x", HeroImageURL: "javascript:alert(1)"}.toPost()
	if in.FeaturedImage != "" || in.Slug != "t" {
		t.Fatalf("got %+v", in)
	}
}

func TestOnlyAdminsGetABlogPictureUploadPass(t *testing.T) {
	h := outsideHarness(t, &fakeBlogService{}, blogKey)
	h.profiles.rows[bob] = accounts.Profile{ID: bob, Role: accounts.RoleAdmin}
	user, admin := h.token(t, alice), h.token(t, bob)

	if res := h.post("/api/v1/admin/blog/images", user, `{"content_type":"image/png","size":10}`); res.Code != http.StatusNotFound {
		t.Fatalf("a non-admin must not get an upload pass, got %d", res.Code)
	}
	for name, body := range map[string]string{
		"not a picture": `{"content_type":"text/html","size":10}`,
		"too big":       `{"content_type":"image/png","size":8388609}`,
		"empty":         `{"content_type":"image/png","size":0}`,
	} {
		if res := h.post("/api/v1/admin/blog/images", admin, body); res.Code != http.StatusBadRequest {
			t.Errorf("%s: got %d", name, res.Code)
		}
	}
	res := h.post("/api/v1/admin/blog/images", admin, `{"content_type":"image/webp","size":2048}`)
	var slot struct {
		Data struct{ Path, Token, Src string } `json:"data"`
	}
	_ = json.Unmarshal(res.Body.Bytes(), &slot)
	name := strings.TrimPrefix(slot.Data.Src, blog.ImagePath)
	if res.Code != http.StatusOK || !blog.ValidImageName(name) || slot.Data.Path != "blog/"+name || slot.Data.Token == "" {
		t.Fatalf("slot: %d %s", res.Code, res.Body)
	}

	picture := h.get("/api/v1/blog/images/"+name, "")
	if picture.Code != http.StatusFound || !strings.HasPrefix(picture.Header().Get("Location"), "https://files.example/blog/"+name) {
		t.Fatalf("a visitor is sent to the picture: %d %v", picture.Code, picture.Header())
	}
	for _, bad := range []string{"secret.png", "not-a-uuid.png", "00000000-0000-4000-8000-000000000000.svg"} {
		if res := h.get("/api/v1/blog/images/"+bad, ""); res.Code != http.StatusNotFound {
			t.Errorf("%s: only stored picture names are served, got %d", bad, res.Code)
		}
	}
}

func TestTheBlogWebhookIsCappedSoItsKeyCannotBeGuessed(t *testing.T) {
	svc := &fakeBlogService{}
	h := outsideHarness(t, svc, blogKey)
	for range blogDeliveriesPerHour {
		h.post("/api/v1/callbacks/blog", "wrong", article)
	}
	if res := h.post("/api/v1/callbacks/blog", blogKey, article); res.Code != http.StatusTooManyRequests || len(svc.posts) != 0 {
		t.Fatalf("past the cap even the right key waits: %d", res.Code)
	}
}

func TestAnOutsideArticleOnAnAdminsSlugIsRefused(t *testing.T) {
	h := outsideHarness(t, &fakeBlogService{err: blog.ErrSlugTaken}, blogKey)
	if res := h.post("/api/v1/callbacks/blog", blogKey, article); res.Code != http.StatusConflict {
		t.Fatalf("a hand-written post's slug is a conflict, got %d %s", res.Code, res.Body)
	}
}

func TestASavedCoverIsServedAndAnUnsafeOneIsNot(t *testing.T) {
	h := outsideHarness(t, &fakeBlogService{}, blogKey)
	res := h.get("/api/v1/covers/tiktok/7301234567890123456", "")
	if res.Code != http.StatusFound || !strings.HasPrefix(res.Header().Get("Location"), "https://files.example/covers/tiktok/7301234567890123456") {
		t.Fatalf("got %d %q", res.Code, res.Header().Get("Location"))
	}
	for _, bad := range []string{"/api/v1/covers/youtube/abc", "/api/v1/covers/tiktok/..%2Fsecret"} {
		if res := h.get(bad, ""); res.Code != http.StatusNotFound {
			t.Errorf("%s: %d", bad, res.Code)
		}
	}
}
