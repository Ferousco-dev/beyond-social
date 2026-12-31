package discovery

import (
	"context"
	"fmt"
	"log/slog"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/realtime"
	"github.com/Ferousco-dev/beyond-social/server/internal/shortlink"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

const (
	DefaultLimit = 20
	// MaxLimit keeps a search inside its price: each result is billed by Apify
	// (about $0.0037 on TikTok), and 60 cost as much as the search earned.
	MaxLimit         = 30
	maxQueryRunes    = 80
	minQueryRunes    = 2
	maxActivePerUser = 3

	EventUpdated = "discovery.updated"
)

// Params is a search request: a term (hashtags start with #) or one video URL.
type Params struct {
	Platform video.Platform
	Query    string
	URL      string
	Limit    int
	// Country is a two-letter code; TikTok searches as if from there.
	Country string
	// Industry is the business the search is for. It decides what the words mean.
	Industry string
}

// maxIndustryRunes matches the longest industry a person can type at sign-up.
const maxIndustryRunes = 60

var countryCode = regexp.MustCompile(`^[A-Z]{2}$`)

// Biller charges for searches. Close settles a delivered search and refunds a
// failed one; it must be safe to repeat.
//
// A search is delivered when its owner reads the results, not when it finishes:
// a person who left the page, or started a newer search first, never sees it.
// Results nobody reads within UnseenRefundAfter are refunded by the sweeper.
type Biller interface {
	Reserve(ctx context.Context, userID, discoveryID string) error
	Close(ctx context.Context, userID, discoveryID string, delivered bool) error
}

// UnseenRefundAfter is how long a finished search waits for its owner to read it.
const UnseenRefundAfter = 30 * time.Minute

// chargeTimeout bounds taking or closing a search's charge.
const chargeTimeout = 30 * time.Second

type Service struct {
	repo      Repository
	publisher realtime.Publisher
	biller    Biller
	quota     func(ctx context.Context, userID string) (int, error)
	links     LinkResolver
}

// LinkResolver turns a share-sheet link into the post's own address.
type LinkResolver interface {
	Resolve(ctx context.Context, raw string) (string, error)
}

// WithLinkResolver lets a shortened link (vm.tiktok.com and the like) be used.
func (s *Service) WithLinkResolver(r LinkResolver) *Service {
	s.links = r
	return s
}

// WithQuota limits a search before it is queued. It returns the most results the
// search may have, where zero means no cap, or an error that refuses it.
func (s *Service) WithQuota(allow func(ctx context.Context, userID string) (int, error)) *Service {
	s.quota = allow
	return s
}

// WithBiller turns on charging. Without one searches are free.
func (s *Service) WithBiller(b Biller) *Service {
	s.biller = b
	return s
}

func NewService(repo Repository, publisher realtime.Publisher) *Service {
	return &Service{repo: repo, publisher: publisher}
}

// Create validates the request and queues it. It returns immediately; the
// actor run happens in the background and progress arrives as events.
func (s *Service) Create(ctx context.Context, userID string, p Params) (Discovery, error) {
	if s.quota != nil && p.URL == "" {
		resultCap, err := s.quota(ctx, userID)
		if err != nil {
			return Discovery{}, err
		}
		if resultCap > 0 && (p.Limit == 0 || p.Limit > resultCap) {
			p.Limit = resultCap
		}
	}
	if s.links != nil && shortlink.IsShort(p.URL) {
		resolved, err := s.links.Resolve(ctx, p.URL)
		if err != nil {
			return Discovery{}, fmt.Errorf("%w: that shortened link could not be opened, so paste the post's own page", ErrInvalid)
		}
		p.URL = resolved
	}
	d, err := validate(userID, p)
	if err != nil {
		return Discovery{}, err
	}
	active, err := s.repo.CountActive(ctx, userID)
	if err != nil {
		return Discovery{}, err
	}
	if active >= maxActivePerUser {
		return Discovery{}, ErrTooManyBusy
	}
	created, err := s.repo.Create(ctx, d)
	if err != nil {
		return Discovery{}, err
	}
	if s.biller != nil {
		// The row is already there for a worker to claim, so neither step may die
		// with a caller who hung up: that would leave a search that runs unpaid.
		fundCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), chargeTimeout)
		defer cancel()
		if err := s.biller.Reserve(fundCtx, userID, created.ID); err != nil {
			if _, failErr := s.repo.Advance(fundCtx, created.ID, Update{Status: StatusFailed, Error: "not charged"}); failErr != nil {
				slog.Error("close unfunded discovery", "discovery_id", created.ID, "error", failErr)
			}
			return Discovery{}, err
		}
	}
	publish(s.publisher, created)
	return created, nil
}

func (s *Service) Get(ctx context.Context, userID, id string) (Discovery, error) {
	return s.repo.Get(ctx, userID, id)
}

// Videos returns one page of results; hasMore is learned from an extra row.
func (s *Service) Videos(ctx context.Context, userID, id string, limit, offset int) ([]video.Video, bool, error) {
	// Ownership is checked on the discovery itself so a foreign ID is a 404,
	// not an empty page.
	d, err := s.repo.Get(ctx, userID, id)
	if err != nil {
		return nil, false, err
	}
	rows, err := s.repo.ListVideos(ctx, userID, id, limit+1, offset)
	if err != nil {
		return nil, false, err
	}
	s.keepCharge(ctx, d)
	if len(rows) > limit {
		return rows[:limit], true, nil
	}
	return rows, false, nil
}

// Delivered keeps the charge for a finished search whose results reached its
// owner some other way than Videos, such as a step of a plan reading them.
func (s *Service) Delivered(ctx context.Context, userID, id string) error {
	d, err := s.repo.Get(ctx, userID, id)
	if err != nil {
		return err
	}
	s.keepCharge(ctx, d)
	return nil
}

// keepCharge settles a completed search, and refunds one that found nothing even
// when it is read before the worker has refunded it. Closing is idempotent, so reading the
// results again costs nothing more. A failure is logged: the sweeper refunds it.
func (s *Service) keepCharge(ctx context.Context, d Discovery) {
	if s.biller == nil || d.Status != StatusCompleted {
		return
	}
	closeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), chargeTimeout)
	defer cancel()
	if err := s.biller.Close(closeCtx, d.UserID, d.ID, d.ResultCount > 0); err != nil {
		slog.Error("keep search charge", "discovery_id", d.ID, "error", err)
	}
}

func (s *Service) Video(ctx context.Context, userID, videoID string) (video.Video, error) {
	return s.repo.GetVideo(ctx, userID, videoID)
}

func validate(userID string, p Params) (Discovery, error) {
	limit := p.Limit
	if limit == 0 {
		limit = DefaultLimit
	}
	if limit > MaxLimit {
		// Older pages still ask for more; give them the most a search allows.
		limit = MaxLimit
	}
	if limit < 1 {
		return Discovery{}, fmt.Errorf("%w: limit must be between 1 and %d", ErrInvalid, MaxLimit)
	}
	d := Discovery{UserID: userID, RequestedLimit: limit, Status: StatusQueued}

	switch {
	case p.Query != "" && p.URL != "":
		return Discovery{}, fmt.Errorf("%w: send either query or url, not both", ErrInvalid)
	case p.URL != "":
		platform, normalized, err := video.ParsePageURL(p.URL)
		if err != nil {
			return Discovery{}, fmt.Errorf("%w: %v", ErrInvalid, err)
		}
		if p.Platform != "" && p.Platform != platform {
			return Discovery{}, fmt.Errorf("%w: url is not a %s link", ErrInvalid, p.Platform)
		}
		d.Platform, d.Kind, d.Query, d.RequestedLimit = platform, KindURL, normalized, 1
	case p.Query != "":
		if !p.Platform.Valid() {
			return Discovery{}, fmt.Errorf("%w: platform must be tiktok, instagram or youtube", ErrInvalid)
		}
		q := strings.TrimSpace(p.Query)
		if n := utf8.RuneCountInString(q); n < minQueryRunes || n > maxQueryRunes || strings.IndexFunc(q, unicode.IsControl) >= 0 {
			return Discovery{}, fmt.Errorf("%w: search term must be %d-%d characters", ErrInvalid, minQueryRunes, maxQueryRunes)
		}
		d.Platform, d.Kind, d.Query = p.Platform, KindSearch, q
		country := strings.ToUpper(strings.TrimSpace(p.Country))
		if country != "" && !countryCode.MatchString(country) {
			return Discovery{}, fmt.Errorf("%w: country must be a two-letter code", ErrInvalid)
		}
		industry := strings.TrimSpace(p.Industry)
		if utf8.RuneCountInString(industry) > maxIndustryRunes || strings.IndexFunc(industry, unicode.IsControl) >= 0 {
			return Discovery{}, fmt.Errorf("%w: industry must be at most %d characters", ErrInvalid, maxIndustryRunes)
		}
		d.Country, d.Industry = country, industry
	default:
		return Discovery{}, fmt.Errorf("%w: query or url is required", ErrInvalid)
	}
	return d, nil
}

func publish(p realtime.Publisher, d Discovery) {
	if p == nil {
		return
	}
	event, err := realtime.NewEvent(EventUpdated, d.ID, d)
	if err != nil {
		slog.Error("build discovery event", "discovery_id", d.ID, "error", err)
		return
	}
	p.Publish(d.UserID, event)
}
