package database

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/cast"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/google/uuid"
)

func TestASavedSheetBelongsToOnePersonAndKeepsItsNewestPictures(t *testing.T) {
	pool := testPool(t)
	ctx := t.Context()
	store := NewCastStore(pool)
	owner, other := uuid.NewString(), uuid.NewString()
	for _, id := range []string{owner, other} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "C"); err != nil {
			t.Fatal(err)
		}
	}
	key := strings.Repeat("a", 64)
	drawn := time.Now().Add(-time.Hour).UTC().Truncate(time.Second)
	first := generate.SavedSheet{Name: "Mei", Look: "Mei in a flat", AspectRatio: "9:16", Sheet: generate.Sheet{Scene: "https://kie.example/1.jpg", Portrait: "https://kie.example/2.jpg"}, DrawnAt: drawn, LinksUntil: drawn.Add(12 * 24 * time.Hour)}
	if err := store.Save(ctx, owner, key, first); err != nil {
		t.Fatal(err)
	}
	got, found, err := store.Find(ctx, owner, key)
	if err != nil || !found || got.Sheet != first.Sheet || !got.DrawnAt.Equal(first.DrawnAt) || !got.LinksUntil.Equal(first.LinksUntil) {
		t.Fatalf("the sheet comes back as saved: %+v %v %v", got, found, err)
	}
	if _, found, err := store.Find(ctx, other, key); err != nil || found {
		t.Fatalf("another person never sees it: %v %v", found, err)
	}

	members, err := store.List(ctx, owner)
	if err != nil || len(members) != 1 || members[0].Name != "Mei" {
		t.Fatalf("the cast lists it: %+v %v", members, err)
	}
	id := members[0].ID
	if theirs, _ := store.List(ctx, other); len(theirs) != 0 {
		t.Fatalf("another person's cast is empty: %+v", theirs)
	}
	if _, err := store.Rename(ctx, other, id, "Stolen"); !errors.Is(err, cast.ErrNotFound) {
		t.Fatalf("another person renamed it: %v", err)
	}
	if err := store.Delete(ctx, other, id); !errors.Is(err, cast.ErrNotFound) {
		t.Fatalf("another person removed it: %v", err)
	}
	if renamed, err := store.Rename(ctx, owner, id, "Mei Lin"); err != nil || renamed.Name != "Mei Lin" {
		t.Fatalf("rename: %+v %v", renamed, err)
	}

	newer := first
	newer.Name, newer.Sheet.Scene, newer.DrawnAt = "Mei", "https://kie.example/3.jpg", time.Now().UTC().Truncate(time.Second)
	if err := store.Save(ctx, owner, key, newer); err != nil {
		t.Fatal(err)
	}
	if got, _, _ := store.Find(ctx, owner, key); got.Sheet.Scene != newer.Sheet.Scene || !got.DrawnAt.Equal(newer.DrawnAt) || got.Name != "Mei Lin" {
		t.Fatalf("drawing a look again replaces its pictures and keeps the person's own name: %+v", got)
	}
	if err := store.Save(ctx, owner, strings.Repeat("b", 64), generate.SavedSheet{Look: "x", AspectRatio: "9:16", Sheet: generate.Sheet{Scene: "http://not-secure.example/1.jpg"}, DrawnAt: time.Now(), LinksUntil: time.Now()}); err == nil {
		t.Fatal("only https pictures are saved")
	}
	if err := store.Delete(ctx, owner, id); err != nil {
		t.Fatal(err)
	}
	if _, found, _ := store.Find(ctx, owner, key); found {
		t.Fatal("a removed cast member is gone, so the look is drawn fresh next time")
	}
}
