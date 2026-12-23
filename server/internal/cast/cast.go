// Package cast is the people and places a person's videos have been drawn
// with, shown so they can be named, looked at and removed. The pictures
// themselves are drawn and kept by package generate.
package cast

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/media"
)

const maxName = 40

var (
	ErrNotFound = errors.New("cast member not found")
	ErrInvalid  = errors.New("give them a name of up to 40 characters")
)

// Member is one saved look.
type Member struct {
	ID              string    `json:"id"`
	Name            string    `json:"name"`
	Look            string    `json:"look"`
	AspectRatio     string    `json:"aspect_ratio"`
	DrawnAt         time.Time `json:"drawn_at"`
	SceneMediaID    string    `json:"-"`
	PortraitMediaID string    `json:"-"`
	// SceneURL and PortraitURL are short-lived links for display, set when listing.
	SceneURL    string `json:"scene_url"`
	PortraitURL string `json:"portrait_url"`
}

// Repository persists the cast. *database.CastStore satisfies it.
type Repository interface {
	List(ctx context.Context, userID string) ([]Member, error)
	Rename(ctx context.Context, userID, id, name string) (Member, error)
	Delete(ctx context.Context, userID, id string) error
}

// Links signs the person's own files. *media.Service satisfies it.
type Links interface {
	ViewLinks(ctx context.Context, userID string, ids []string) map[string]media.Link
}

type Service struct {
	repo  Repository
	links Links
}

func NewService(repo Repository, links Links) *Service { return &Service{repo: repo, links: links} }

// List returns the cast members whose pictures the person holds a copy of,
// newest first, each with links to show them.
func (s *Service) List(ctx context.Context, userID string) ([]Member, error) {
	all, err := s.repo.List(ctx, userID)
	if err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(all)*2)
	for _, m := range all {
		for _, id := range []string{m.SceneMediaID, m.PortraitMediaID} {
			if id != "" {
				ids = append(ids, id)
			}
		}
	}
	links := s.links.ViewLinks(ctx, userID, ids)
	shown := make([]Member, 0, len(all))
	for _, m := range all {
		m.SceneURL, m.PortraitURL = links[m.SceneMediaID].URL, links[m.PortraitMediaID].URL
		if m.SceneURL == "" {
			continue
		}
		shown = append(shown, m)
	}
	return shown, nil
}

func (s *Service) Rename(ctx context.Context, userID, id, name string) (Member, error) {
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > maxName {
		return Member{}, ErrInvalid
	}
	return s.repo.Rename(ctx, userID, id, name)
}

// Delete forgets a cast member. The next video with the same look draws a new
// person.
func (s *Service) Delete(ctx context.Context, userID, id string) error {
	return s.repo.Delete(ctx, userID, id)
}
