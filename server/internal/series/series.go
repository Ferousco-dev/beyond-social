// Package series groups videos into episodes that share one cast and carry on
// one story. A series holds the cast's look, word for word, and each episode
// leaves a short note of what happened; the next episode's script is written
// from those notes.
package series

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

const (
	MaxName    = 60
	MaxLook    = 300
	MaxSummary = 400
	// MaxSeries and MaxEpisodes bound what one person can keep.
	MaxSeries   = 50
	MaxEpisodes = 200
	// RecapEpisodes is how many of the latest episodes the next one is written from.
	RecapEpisodes = 6
)

var (
	ErrNotFound = errors.New("series not found")
	ErrInvalid  = errors.New("invalid series")
	ErrFull     = errors.New("no room for more")
)

// Series is one show. Episodes counts what has been made; Latest is what the
// newest episode was about.
type Series struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Look        string    `json:"look"`
	AspectRatio string    `json:"aspect_ratio"`
	Episodes    int       `json:"episodes"`
	Latest      string    `json:"latest,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
}

// Episode is one video of a series.
type Episode struct {
	Number  int    `json:"number"`
	Summary string `json:"summary"`
}

// Story is what the next episode is written from: the cast's look and the
// latest episodes, oldest first.
type Story struct {
	Name    string
	Look    string
	Next    int
	Earlier []Episode
}

// Repository persists series. *database.SeriesStore satisfies it. Every call
// names the person, so one person never reads or changes another's.
type Repository interface {
	Create(ctx context.Context, userID string, s Series) (Series, error)
	List(ctx context.Context, userID string) ([]Series, error)
	Delete(ctx context.Context, userID, id string) error
	// AddEpisode gives the episode the next number. The same key returns the
	// episode it already made.
	AddEpisode(ctx context.Context, userID, id, key, summary string) (Episode, error)
	Story(ctx context.Context, userID, id string, latest int) (Story, error)
}

type Service struct{ repo Repository }

func NewService(repo Repository) *Service { return &Service{repo: repo} }

func (s *Service) List(ctx context.Context, userID string) ([]Series, error) {
	return s.repo.List(ctx, userID)
}

// Create starts a series from a name and the look its cast was drawn with.
func (s *Service) Create(ctx context.Context, userID, name, look, aspectRatio string) (Series, error) {
	name, look = oneLine(name), strings.TrimSpace(look)
	if name == "" || utf8.RuneCountInString(name) > MaxName || look == "" || utf8.RuneCountInString(look) > MaxLook {
		return Series{}, ErrInvalid
	}
	switch aspectRatio {
	case "9:16", "16:9", "1:1":
	default:
		return Series{}, ErrInvalid
	}
	return s.repo.Create(ctx, userID, Series{Name: name, Look: look, AspectRatio: aspectRatio})
}

func (s *Service) Delete(ctx context.Context, userID, id string) error {
	if _, err := uuid.Parse(id); err != nil {
		return ErrNotFound
	}
	return s.repo.Delete(ctx, userID, id)
}

// AddEpisode records that a video was made as the series' next episode. A
// summary longer than the limit is cut on a word.
func (s *Service) AddEpisode(ctx context.Context, userID, id, key, summary string) (Episode, error) {
	if _, err := uuid.Parse(id); err != nil {
		return Episode{}, ErrNotFound
	}
	if _, err := uuid.Parse(key); err != nil {
		return Episode{}, ErrInvalid
	}
	summary = cut(oneLine(summary), MaxSummary)
	if summary == "" {
		return Episode{}, ErrInvalid
	}
	return s.repo.AddEpisode(ctx, userID, id, key, summary)
}

// Story returns what the next episode is written from.
func (s *Service) Story(ctx context.Context, userID, id string) (Story, error) {
	if _, err := uuid.Parse(id); err != nil {
		return Story{}, ErrNotFound
	}
	return s.repo.Story(ctx, userID, id, RecapEpisodes)
}

func oneLine(text string) string { return strings.Join(strings.Fields(text), " ") }

func cut(text string, limit int) string {
	runes := []rune(text)
	if len(runes) <= limit {
		return text
	}
	short := string(runes[:limit])
	if space := strings.LastIndex(short, " "); space > limit/2 {
		short = short[:space]
	}
	return short
}
