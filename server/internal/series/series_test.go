package series

import (
	"context"
	"errors"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/google/uuid"
)

type memory struct {
	created Series
	summary string
}

func (m *memory) Create(_ context.Context, _ string, s Series) (Series, error) {
	m.created = s
	return s, nil
}
func (m *memory) List(context.Context, string) ([]Series, error) { return nil, nil }
func (m *memory) Delete(context.Context, string, string) error   { return nil }
func (m *memory) AddEpisode(_ context.Context, _, _, _, summary string) (Episode, error) {
	m.summary = summary
	return Episode{Number: 1, Summary: summary}, nil
}
func (m *memory) Story(context.Context, string, string, int) (Story, error) { return Story{}, nil }

func TestASeriesNeedsANameALookAndARealShape(t *testing.T) {
	repo := &memory{}
	s := NewService(repo)
	for name, in := range map[string][3]string{
		"no name":   {"  ", "Ada in her bakery", "9:16"},
		"long name": {strings.Repeat("n", MaxName+1), "Ada in her bakery", "9:16"},
		"no look":   {"Bakery days", " ", "9:16"},
		"long look": {"Bakery days", strings.Repeat("l", MaxLook+1), "9:16"},
		"odd shape": {"Bakery days", "Ada in her bakery", "4:3"},
		"no shape":  {"Bakery days", "Ada in her bakery", ""},
	} {
		if _, err := s.Create(context.Background(), "u", in[0], in[1], in[2]); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s was accepted: %v", name, err)
		}
	}
	if _, err := s.Create(context.Background(), "u", "  Bakery\n days ", " Ada in her bakery ", "9:16"); err != nil || repo.created.Name != "Bakery days" || repo.created.Look != "Ada in her bakery" {
		t.Fatalf("a good series is saved tidy: %+v %v", repo.created, err)
	}
}

func TestAnEpisodeNoteIsOneShortLine(t *testing.T) {
	repo := &memory{}
	s := NewService(repo)
	id, key := uuid.NewString(), uuid.NewString()
	if _, err := s.AddEpisode(context.Background(), "u", id, key, strings.Repeat("word ", 200)); err != nil {
		t.Fatal(err)
	}
	if n := utf8.RuneCountInString(repo.summary); n > MaxSummary || strings.HasSuffix(repo.summary, " ") || strings.Contains(repo.summary, "\n") {
		t.Fatalf("the note is %d characters: %q", n, repo.summary)
	}
	if _, err := s.AddEpisode(context.Background(), "u", id, key, " \n "); !errors.Is(err, ErrInvalid) {
		t.Fatalf("an empty note was kept: %v", err)
	}
	if _, err := s.AddEpisode(context.Background(), "u", id, "not-a-key", "Ada opens"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("an episode with no key was kept: %v", err)
	}
	if _, err := s.AddEpisode(context.Background(), "u", "nope", key, "Ada opens"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("a made-up series id: %v", err)
	}
}
