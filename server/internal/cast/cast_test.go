package cast

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/media"
)

type memRepo struct{ members map[string][]Member }

func (r memRepo) List(_ context.Context, userID string) ([]Member, error) {
	return r.members[userID], nil
}

func (r memRepo) Rename(_ context.Context, userID, id, name string) (Member, error) {
	for _, m := range r.members[userID] {
		if m.ID == id {
			m.Name = name
			return m, nil
		}
	}
	return Member{}, ErrNotFound
}

func (r memRepo) Delete(context.Context, string, string) error { return nil }

type ownLinks struct{ owner string }

func (l ownLinks) ViewLinks(_ context.Context, userID string, ids []string) map[string]media.Link {
	out := map[string]media.Link{}
	if userID != l.owner {
		return out
	}
	for _, id := range ids {
		if id != "lost" {
			out[id] = media.Link{URL: "https://files.example/" + id}
		}
	}
	return out
}

func TestTheCastShowsOnlyMembersWhosePicturesAreStillHeld(t *testing.T) {
	repo := memRepo{members: map[string][]Member{"u1": {
		{ID: "a", Name: "Mei", SceneMediaID: "s1", PortraitMediaID: "p1"},
		{ID: "b", Name: "Gone", SceneMediaID: "lost"},
		{ID: "c", Name: "Never copied"},
	}}}
	got, err := NewService(repo, ownLinks{owner: "u1"}).List(context.Background(), "u1")
	if err != nil || len(got) != 1 || got[0].ID != "a" || got[0].SceneURL != "https://files.example/s1" || got[0].PortraitURL != "https://files.example/p1" {
		t.Fatalf("only a member with a picture to show is listed: %+v %v", got, err)
	}
}

func TestACastNameIsShortAndNeverEmpty(t *testing.T) {
	svc := NewService(memRepo{members: map[string][]Member{"u1": {{ID: "a"}}}}, ownLinks{owner: "u1"})
	for _, bad := range []string{"", "   ", strings.Repeat("x", 41)} {
		if _, err := svc.Rename(context.Background(), "u1", "a", bad); !errors.Is(err, ErrInvalid) {
			t.Fatalf("%q was taken as a name: %v", bad, err)
		}
	}
	if m, err := svc.Rename(context.Background(), "u1", "a", "  Mei Lin "); err != nil || m.Name != "Mei Lin" {
		t.Fatalf("rename: %+v %v", m, err)
	}
	if _, err := svc.Rename(context.Background(), "u2", "a", "Mine now"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("someone else's cast member was renamed: %v", err)
	}
}
