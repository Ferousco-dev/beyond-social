package httpserver

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/blog"
	"github.com/google/uuid"
)

// BlogImages stores blog pictures. *storage.Client satisfies it.
type BlogImages interface {
	SignedUploadToken(ctx context.Context, bucket, path string) (string, error)
	SignedURL(ctx context.Context, bucket, path string, ttl time.Duration) (string, error)
}

const (
	blogImageBucket   = "user-media"
	blogImageFolder   = "blog/"
	maxBlogImageBytes = 8 << 20
	maxInboundBytes   = 4 << 20
	blogImageLife     = 24 * time.Hour
	blogImageCache    = "public, max-age=3600"
)

// blogImageSlot hands an admin a one-time pass to upload one picture for a post.
func (a *App) blogImageSlot(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ContentType string `json:"content_type"`
		Size        int64  `json:"size"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	ext, ok := blog.ImageTypes[req.ContentType]
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request", "use a PNG, JPG, WebP or GIF picture")
		return
	}
	if req.Size <= 0 || req.Size > maxBlogImageBytes {
		writeError(w, http.StatusBadRequest, "invalid_request", "pictures can be up to 8 MB")
		return
	}
	name := uuid.NewString() + "." + ext
	token, err := a.deps.BlogImages.SignedUploadToken(r.Context(), blogImageBucket, blogImageFolder+name)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, map[string]string{
		"bucket": blogImageBucket, "path": blogImageFolder + name, "token": token, "src": blog.ImagePath + name,
	})
}

// blogImage sends a visitor to a blog picture. Pictures sit in private storage,
// so each visit gets a short-lived link; the name is a random UUID.
func (a *App) blogImage(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	if !blog.ValidImageName(name) {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that picture; it may have been deleted, so refresh the page")
		return
	}
	link, err := a.deps.BlogImages.SignedURL(r.Context(), blogImageBucket, blogImageFolder+name, blogImageLife)
	if err != nil {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that picture; it may have been deleted, so refresh the page")
		return
	}
	w.Header().Set("Cache-Control", blogImageCache)
	http.Redirect(w, r, link, http.StatusFound)
}

// outsideArticle is what an AI writing tool such as BabyLoveGrowth sends. Only
// the fields used are named; anything else the tool adds is ignored.
type outsideArticle struct {
	Title           string `json:"title"`
	Slug            string `json:"slug"`
	MetaDescription string `json:"metaDescription"`
	ContentMarkdown string `json:"content_markdown"`
	HeroImageURL    string `json:"heroImageUrl"`
	Keywords        string `json:"keywords"`
}

var htmlTag = regexp.MustCompile(`(?is)<script.*?</script>|<[^>]+>`)

// toPost maps an outside article onto a post. Markdown is kept as written;
// stray HTML is dropped because the blog never renders raw HTML.
func (o outsideArticle) toPost() blog.Input {
	slug := blog.SlugFrom(o.Slug)
	if slug == "" {
		slug = blog.SlugFrom(o.Title)
	}
	description := blog.Clip(o.MetaDescription, 500)
	in := blog.Input{
		Slug: slug, Title: blog.Clip(o.Title, 200), Excerpt: description, SEODescription: description,
		Content: strings.TrimSpace(htmlTag.ReplaceAllString(o.ContentMarkdown, "")), Tags: []string{},
	}
	if strings.HasPrefix(o.HeroImageURL, "https://") {
		in.FeaturedImage = o.HeroImageURL
	}
	if keyword := blog.Clip(o.Keywords, 40); keyword != "" {
		in.Tags = []string{keyword}
	}
	return in
}

// blogDeliveriesPerHour is far more than a writing tool sends, and far too few to guess a key.
const blogDeliveriesPerHour = 120

// receiveArticle publishes an article pushed by an AI writing tool. The tool
// signs in with the key an admin saved under Provider keys, sent as a bearer
// token or X-API-Key. Replies are always JSON with success and, when live, the
// post's address, because that is what such tools read.
func (a *App) receiveArticle(w http.ResponseWriter, r *http.Request) {
	if allowed, _ := a.blogDeliveries.allow("blog-webhook"); !allowed {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusTooManyRequests)
		_, _ = w.Write([]byte(`{"success":false,"error":"too many deliveries this hour"}`))
		return
	}
	reply := func(status int, body map[string]any) { writeJSON(w, status, body) }
	secret := ""
	if a.deps.BlogWebhookSecret != nil {
		secret = a.deps.BlogWebhookSecret(r.Context())
	}
	if secret == "" {
		reply(http.StatusServiceUnavailable, map[string]any{"success": false, "error": "blog publishing is not set up"})
		return
	}
	given := strings.TrimSpace(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "))
	if given == "" || given == r.Header.Get("Authorization") {
		given = r.Header.Get("X-API-Key")
	}
	if subtle.ConstantTimeCompare([]byte(given), []byte(secret)) != 1 {
		reply(http.StatusUnauthorized, map[string]any{"success": false, "error": "unauthorized"})
		return
	}
	var article outsideArticle
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxInboundBytes)).Decode(&article); err != nil {
		reply(http.StatusBadRequest, map[string]any{"success": false, "error": "the article could not be read"})
		return
	}
	in := article.toPost()
	if in.Content == "" {
		reply(http.StatusBadRequest, map[string]any{"success": false, "error": "content_markdown is empty"})
		return
	}
	post, created, err := a.deps.Blog.Publish(r.Context(), in)
	switch {
	case errors.Is(err, blog.ErrInvalid):
		reply(http.StatusBadRequest, map[string]any{"success": false, "error": "the article is missing a title or slug"})
	case errors.Is(err, blog.ErrSlugTaken):
		reply(http.StatusConflict, map[string]any{"success": false, "error": "a post written on the site already uses this slug; change the slug and send it again"})
	case err != nil:
		slog.Error("publish outside article", "error", err)
		reply(http.StatusInternalServerError, map[string]any{"success": false, "error": "the article could not be saved"})
	default:
		slog.Info("outside article published", "slug", post.Slug, "new", created)
		reply(http.StatusOK, map[string]any{"success": true, "link": strings.TrimRight(a.deps.AppURL, "/") + "/blog/" + post.Slug})
	}
}
