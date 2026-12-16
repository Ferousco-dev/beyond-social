// Package insights collects per-video engagement and learns posting times
// from it. Each platform has its own reader: YouTube's public counters,
// TikTok's video query and Instagram's post insights. A post whose numbers
// cannot be read (private, still processing, or a sign-in without the
// scope) is skipped instead of recorded as zeros that would poison the
// recommendations.
package insights

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/social"
)

// Metrics is one engagement snapshot.
// The JSON names are what the website reads; TestMetricsAreSentWithTheNamesTheSiteReads holds them.
type Metrics struct {
	PostID      string    `json:"post_id"`
	Views       int64     `json:"views"`
	Likes       int64     `json:"likes"`
	Comments    int64     `json:"comments"`
	Shares      int64     `json:"shares"`
	CollectedAt time.Time `json:"collected_at"`
}

// Sample pairs a finished post's send time with its latest standing.
type Sample struct {
	ScheduledAt time.Time
	Views       int64
	Likes       int64
	Comments    int64
	Shares      int64
}

// Slot is one recommended posting time with its evidence.
type Slot struct {
	Weekday time.Weekday `json:"weekday"`
	Hour    int          `json:"hour"`
	Score   float64      `json:"score"`
	Posts   int          `json:"posts"`
}

// DuePost is a published post whose metrics are stale or missing.
type DuePost struct {
	ID         string
	UserID     string
	Platform   social.Platform
	ExternalID string
}

var ErrNoMetrics = errors.New("no metrics collected yet")

const (
	// collectEvery sets staleness: a post is re-read when its newest snapshot
	// is older than this.
	collectEvery = 6 * time.Hour
	// collectBatch bounds the posts one collector pass reads; dueWindow is how
	// many due posts it looks through to find them.
	collectBatch = 20
	dueWindow    = 200
	// failedRest is how long a post whose numbers could not be read waits
	// before it is tried again, so private or unreadable posts never crowd
	// out the readable ones.
	failedRest = 24 * time.Hour
	// minBucketPosts keeps one viral post from declaring a time slot.
	minBucketPosts = 2
	// maxSlots caps the advice to a readable few.
	maxSlots = 3
)

// Repository persists snapshots. *database.MetricsStore satisfies it.
type Repository interface {
	Insert(ctx context.Context, userID, postID string, views, likes, comments, shares int64) (Metrics, error)
	Latest(ctx context.Context, userID, postID string) (Metrics, error)
	History(ctx context.Context, userID, postID string, limit int) ([]Metrics, error)
	Recent(ctx context.Context, userID string, posts, perPost int) (map[string][]Metrics, error)
	Samples(ctx context.Context, userID string, platform social.Platform, days int) ([]Sample, error)
	DuePublished(ctx context.Context, staleBefore time.Time, limit int) ([]DuePost, error)
}

// TokenSource signs metric reads as the user.
type TokenSource interface {
	Token(ctx context.Context, userID string, platform social.Platform) (social.Tokens, social.Connection, error)
}

// StatsFetcher reads public counters from one provider.
type StatsFetcher interface {
	VideoStats(ctx context.Context, access, videoID string) (social.Stats, error)
}

type Service struct {
	repo     Repository
	tokens   TokenSource
	fetchers map[social.Platform]StatsFetcher
	failed   map[string]time.Time
	now      func() time.Time
}

func NewService(repo Repository, tokens TokenSource, youtube StatsFetcher) *Service {
	return &Service{repo: repo, tokens: tokens, fetchers: map[social.Platform]StatsFetcher{social.YouTube: youtube}, failed: map[string]time.Time{}, now: time.Now}
}

// WithPlatform adds a platform's reader.
func (s *Service) WithPlatform(platform social.Platform, f StatsFetcher) *Service {
	s.fetchers[platform] = f
	return s
}

func (s *Service) Latest(ctx context.Context, userID, postID string) (Metrics, error) {
	return s.repo.Latest(ctx, userID, postID)
}

func (s *Service) History(ctx context.Context, userID, postID string) ([]Metrics, error) {
	return s.repo.History(ctx, userID, postID, 30)
}

// Recent reads the snapshots of the newest published posts together, so a page
// showing many posts asks once instead of once per post.
func (s *Service) Recent(ctx context.Context, userID string, posts int) (map[string][]Metrics, error) {
	return s.repo.Recent(ctx, userID, posts, 30)
}

// Collect refreshes one round of stale YouTube posts. Anything else is
// skipped openly: recording zeros for unmeasurable platforms would read as
// failure and teach the recommender lies.
func (s *Service) Collect(ctx context.Context) (int, error) {
	now := s.now()
	due, err := s.repo.DuePublished(ctx, now.Add(-collectEvery), dueWindow)
	if err != nil {
		return 0, err
	}
	for id, at := range s.failed {
		if now.Sub(at) >= failedRest {
			delete(s.failed, id)
		}
	}
	collected, tried := 0, 0
	for _, post := range due {
		fetcher, ok := s.fetchers[post.Platform]
		if !ok || fetcher == nil || post.ExternalID == "" {
			continue
		}
		if _, resting := s.failed[post.ID]; resting {
			continue
		}
		if tried == collectBatch {
			break
		}
		tried++
		tokens, _, err := s.tokens.Token(ctx, post.UserID, post.Platform)
		if err != nil {
			s.failed[post.ID] = now
			continue
		}
		stats, err := fetcher.VideoStats(ctx, tokens.Access, post.ExternalID)
		if err != nil {
			s.failed[post.ID] = now
			continue
		}
		if _, err := s.repo.Insert(ctx, post.UserID, post.ID, stats.Views, stats.Likes, stats.Comments, stats.Shares); err != nil {
			return collected, err
		}
		collected++
	}
	return collected, nil
}

// Collector runs collection rounds on an interval, like the sweeper.
type Collector struct {
	service *Service
	every   time.Duration
}

// NewCollector schedules Collect on every.
func NewCollector(service *Service, every time.Duration) *Collector {
	return &Collector{service: service, every: every}
}

// Run collects until ctx ends.
func (c *Collector) Run(ctx context.Context) {
	ticker := time.NewTicker(c.every)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if _, err := c.service.Collect(ctx); err != nil {
				slog.Error("collect metrics", "error", err)
			}
		}
	}
}

// Recommend ranks weekday-hour buckets by engagement rate from the account's
// own history. Buckets with fewer than minBucketPosts are ignored, and an
// account with no usable history gets no slots rather than generic advice.
func (s *Service) Recommend(ctx context.Context, userID string, platform social.Platform) ([]Slot, error) {
	samples, err := s.repo.Samples(ctx, userID, platform, 90)
	if err != nil {
		return nil, err
	}
	type bucket struct {
		score float64
		posts int
	}
	buckets := make(map[[2]int]*bucket)
	for _, sample := range samples {
		if sample.Views <= 0 {
			continue
		}
		key := [2]int{int(sample.ScheduledAt.Weekday()), sample.ScheduledAt.Hour()}
		entry := buckets[key]
		if entry == nil {
			entry = &bucket{}
			buckets[key] = entry
		}
		entry.score += float64(sample.Likes+sample.Comments*3) / float64(sample.Views)
		entry.posts++
	}
	slots := make([]Slot, 0, len(buckets))
	for key, entry := range buckets {
		if entry.posts < minBucketPosts {
			continue
		}
		slots = append(slots, Slot{Weekday: time.Weekday(key[0]), Hour: key[1], Score: entry.score / float64(entry.posts), Posts: entry.posts})
	}
	for i := 1; i < len(slots); i++ {
		for j := i; j > 0 && slots[j].Score > slots[j-1].Score; j-- {
			slots[j], slots[j-1] = slots[j-1], slots[j]
		}
	}
	if len(slots) > maxSlots {
		slots = slots[:maxSlots]
	}
	return slots, nil
}
