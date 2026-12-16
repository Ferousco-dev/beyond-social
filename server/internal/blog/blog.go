// Package blog publishes editorial posts. Published posts are public;
// drafts are visible only through the admin API.
package blog

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode/utf8"
)

type Status string

const (
	StatusDraft     Status = "draft"
	StatusPublished Status = "published"
)

// Post is one article. Content is stored as Markdown.
// The JSON names are what the website reads; TestAPostIsSentWithTheNamesTheSiteReads holds them.
type Post struct {
	ID             string     `json:"id"`
	Slug           string     `json:"slug"`
	Title          string     `json:"title"`
	Excerpt        string     `json:"excerpt"`
	Content        string     `json:"content"`
	FeaturedImage  string     `json:"featured_image"`
	Category       string     `json:"category"`
	Tags           []string   `json:"tags"`
	SEOTitle       string     `json:"seo_title"`
	SEODescription string     `json:"seo_description"`
	Status         Status     `json:"status"`
	PublishedAt    *time.Time `json:"published_at"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

// Input carries admin-written fields for create and update.
type Input struct {
	Slug           string
	Title          string
	Excerpt        string
	Content        string
	FeaturedImage  string
	Category       string
	Tags           []string
	SEOTitle       string
	SEODescription string
	Status         Status
}

var (
	ErrInvalid   = errors.New("invalid post")
	ErrNotFound  = errors.New("post not found")
	ErrSlugTaken = errors.New("slug is already used")
)

const (
	maxTitleRunes   = 200
	maxExcerptRunes = 500
	maxCategoryLen  = 80
	maxTags         = 12
	maxTagRunes     = 40
)

// Repository persists posts. *database.BlogStore satisfies it.
type Repository interface {
	ListPublished(ctx context.Context, limit, offset int) ([]Post, error)
	GetPublished(ctx context.Context, slug string) (Post, error)
	Get(ctx context.Context, id string) (Post, error)
	ListAll(ctx context.Context, limit, offset int) ([]Post, error)
	Create(ctx context.Context, in Input) (Post, error)
	Update(ctx context.Context, id string, in Input) (Post, error)
	Delete(ctx context.Context, id string) error
	// UpsertBySlug publishes the post with this slug, creating it or replacing
	// its fields, and reports whether it was new.
	UpsertBySlug(ctx context.Context, in Input) (Post, bool, error)
}

type Service struct {
	repo Repository
}

func NewService(repo Repository) *Service { return &Service{repo: repo} }

func (s *Service) ListPublished(ctx context.Context, limit, offset int) ([]Post, error) {
	return s.repo.ListPublished(ctx, limit, offset)
}

func (s *Service) GetPublished(ctx context.Context, slug string) (Post, error) {
	if !validSlug(slug) {
		return Post{}, ErrNotFound
	}
	return s.repo.GetPublished(ctx, slug)
}

func (s *Service) Get(ctx context.Context, id string) (Post, error) {
	return s.repo.Get(ctx, id)
}

func (s *Service) ListAll(ctx context.Context, limit, offset int) ([]Post, error) {
	return s.repo.ListAll(ctx, limit, offset)
}

// Create validates and publishes immediately when asked: setting status to
// published stamps published_at, so scheduling is explicit, not accidental.
func (s *Service) Create(ctx context.Context, in Input) (Post, error) {
	if err := clean(&in); err != nil {
		return Post{}, err
	}
	return s.repo.Create(ctx, in)
}

func (s *Service) Update(ctx context.Context, id string, in Input) (Post, error) {
	if err := clean(&in); err != nil {
		return Post{}, err
	}
	return s.repo.Update(ctx, id, in)
}

func (s *Service) Delete(ctx context.Context, id string) error {
	return s.repo.Delete(ctx, id)
}

// Publish puts a post from an outside writing tool live. Such tools resend the
// same article when it changes, so the slug names it: a resend replaces the
// post instead of making a second one.
func (s *Service) Publish(ctx context.Context, in Input) (Post, bool, error) {
	in.Status = StatusPublished
	if err := clean(&in); err != nil {
		return Post{}, false, err
	}
	return s.repo.UpsertBySlug(ctx, in)
}

// SlugFrom turns any title or outside slug into a web address part: lowercase
// letters and digits joined by single dashes, at most 120 characters.
func SlugFrom(text string) string {
	var b strings.Builder
	dash := false
	for _, r := range strings.ToLower(text) {
		if b.Len() >= 120 {
			break
		}
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			if dash && b.Len() > 0 {
				b.WriteByte('-')
			}
			dash = false
			b.WriteRune(r)
		default:
			dash = true
		}
	}
	slug := b.String()
	if len(slug) > 120 {
		slug = slug[:120]
	}
	return strings.Trim(slug, "-")
}

// Clip shortens text to at most n characters, on a word boundary when it can.
func Clip(text string, n int) string {
	text = strings.TrimSpace(text)
	if utf8.RuneCountInString(text) <= n {
		return text
	}
	runes := []rune(text)[:n]
	cut := string(runes)
	if i := strings.LastIndex(cut, " "); i > n/2 {
		cut = cut[:i]
	}
	return strings.TrimSpace(cut)
}

// ImagePath is where an uploaded blog picture is served on the site.
const ImagePath = "/blog/images/"

// safeImage allows a cover picture from our own uploads or any https address,
// and nothing else: no javascript:, data: or plain http links.
func safeImage(src string) bool {
	if src == "" {
		return true
	}
	if strings.HasPrefix(src, ImagePath) {
		return ValidImageName(strings.TrimPrefix(src, ImagePath))
	}
	return strings.HasPrefix(src, "https://") && len(src) <= 2000 && !strings.ContainsAny(src, " \t\n\"<>")
}

// ImageTypes are the picture formats the blog accepts, by file ending.
var ImageTypes = map[string]string{"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif"}

// ValidImageName is a stored picture name: a UUID and a known ending.
func ValidImageName(name string) bool {
	stem, ext, ok := strings.Cut(name, ".")
	if !ok || len(stem) != 36 {
		return false
	}
	known := false
	for _, e := range ImageTypes {
		known = known || e == ext
	}
	if !known {
		return false
	}
	for i, r := range stem {
		switch {
		case i == 8 || i == 13 || i == 18 || i == 23:
			if r != '-' {
				return false
			}
		case (r >= '0' && r <= '9') || (r >= 'a' && r <= 'f'):
		default:
			return false
		}
	}
	return true
}

func clean(in *Input) error {
	in.Slug = strings.ToLower(strings.TrimSpace(in.Slug))
	in.Title = strings.TrimSpace(in.Title)
	in.Excerpt = strings.TrimSpace(in.Excerpt)
	in.Category = strings.TrimSpace(in.Category)
	in.FeaturedImage = strings.TrimSpace(in.FeaturedImage)
	if !safeImage(in.FeaturedImage) {
		return errors.Join(ErrInvalid, errors.New("the cover picture must be an upload or an https address"))
	}
	if !validSlug(in.Slug) {
		return errors.Join(ErrInvalid, errors.New("slug must be lowercase letters, digits, and dashes"))
	}
	if in.Title == "" || utf8.RuneCountInString(in.Title) > maxTitleRunes {
		return errors.Join(ErrInvalid, errors.New("title must be 1-200 characters"))
	}
	if utf8.RuneCountInString(in.Excerpt) > maxExcerptRunes {
		return errors.Join(ErrInvalid, errors.New("excerpt must be at most 500 characters"))
	}
	if utf8.RuneCountInString(in.Category) > maxCategoryLen {
		return errors.Join(ErrInvalid, errors.New("category must be at most 80 characters"))
	}
	if len(in.Tags) > maxTags {
		return errors.Join(ErrInvalid, errors.New("at most 12 tags"))
	}
	seen := make(map[string]bool, len(in.Tags))
	tags := in.Tags[:0]
	for _, tag := range in.Tags {
		tag = strings.TrimSpace(tag)
		if tag == "" || utf8.RuneCountInString(tag) > maxTagRunes || seen[tag] {
			continue
		}
		seen[tag] = true
		tags = append(tags, tag)
	}
	in.Tags = tags
	if in.Tags == nil {
		in.Tags = []string{}
	}
	if in.Status != StatusDraft && in.Status != StatusPublished {
		in.Status = StatusDraft
	}
	return nil
}

func validSlug(slug string) bool {
	if slug == "" || len(slug) > 120 {
		return false
	}
	previousDash := true
	for _, r := range slug {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			previousDash = false
		case r == '-' && !previousDash:
			previousDash = true
		default:
			return false
		}
	}
	return !previousDash
}
