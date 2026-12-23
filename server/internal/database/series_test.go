package database

import (
	"errors"
	"sort"
	"sync"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/series"
	"github.com/google/uuid"
)

func seriesPeople(t *testing.T) (*SeriesStore, string, string) {
	t.Helper()
	pool := testPool(t)
	owner, other := uuid.NewString(), uuid.NewString()
	for _, id := range []string{owner, other} {
		if _, err := NewProfileStore(pool).Ensure(t.Context(), id, id[:8]+"@example.com", "S"); err != nil {
			t.Fatal(err)
		}
	}
	return NewSeriesStore(pool), owner, other
}

func TestASeriesAndItsEpisodesBelongToOnePerson(t *testing.T) {
	store, owner, other := seriesPeople(t)
	ctx := t.Context()
	made, err := store.Create(ctx, owner, series.Series{Name: "Bakery days", Look: "Ada in her bakery", AspectRatio: "9:16"})
	if err != nil || made.ID == "" {
		t.Fatalf("create: %+v %v", made, err)
	}
	if _, err := store.AddEpisode(ctx, other, made.ID, uuid.NewString(), "Stolen"); !errors.Is(err, series.ErrNotFound) {
		t.Fatalf("another person added an episode: %v", err)
	}
	if _, err := store.Story(ctx, other, made.ID, 6); !errors.Is(err, series.ErrNotFound) {
		t.Fatalf("another person read the story: %v", err)
	}
	if err := store.Delete(ctx, other, made.ID); !errors.Is(err, series.ErrNotFound) {
		t.Fatalf("another person removed it: %v", err)
	}
	if theirs, _ := store.List(ctx, other); len(theirs) != 0 {
		t.Fatalf("another person's list is empty: %+v", theirs)
	}
	for _, note := range []string{"Ada opens the shop", "The oven breaks", "A stranger helps"} {
		if _, err := store.AddEpisode(ctx, owner, made.ID, uuid.NewString(), note); err != nil {
			t.Fatal(err)
		}
	}
	list, err := store.List(ctx, owner)
	if err != nil || len(list) != 1 || list[0].Episodes != 3 || list[0].Latest != "A stranger helps" {
		t.Fatalf("the list shows the count and the newest note: %+v %v", list, err)
	}
	story, err := store.Story(ctx, owner, made.ID, 2)
	if err != nil || story.Look != "Ada in her bakery" || story.Next != 4 || len(story.Earlier) != 2 || story.Earlier[0].Number != 2 || story.Earlier[1].Summary != "A stranger helps" {
		t.Fatalf("the story is the newest episodes, oldest first: %+v %v", story, err)
	}
	if err := store.Delete(ctx, owner, made.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Story(ctx, owner, made.ID, 6); !errors.Is(err, series.ErrNotFound) {
		t.Fatalf("a removed series still has a story: %v", err)
	}
}

func TestEpisodesAddedAtOnceEachGetTheirOwnNumberAndAKeyCountsOnce(t *testing.T) {
	store, owner, _ := seriesPeople(t)
	ctx := t.Context()
	made, err := store.Create(ctx, owner, series.Series{Name: "Race", Look: "Ada", AspectRatio: "9:16"})
	if err != nil {
		t.Fatal(err)
	}
	const racers = 12
	numbers := make([]int, racers)
	var wg sync.WaitGroup
	for i := range racers {
		wg.Go(func() {
			ep, err := store.AddEpisode(ctx, owner, made.ID, uuid.NewString(), "An episode")
			if err != nil {
				t.Errorf("racer %d: %v", i, err)
				return
			}
			numbers[i] = ep.Number
		})
	}
	wg.Wait()
	sort.Ints(numbers)
	for i, n := range numbers {
		if n != i+1 {
			t.Fatalf("numbers are 1 to %d with no gap or repeat, got %v", racers, numbers)
		}
	}
	key := uuid.NewString()
	same := make([]int, racers)
	for i := range racers {
		wg.Go(func() {
			ep, err := store.AddEpisode(ctx, owner, made.ID, key, "Pressed twice")
			if err != nil {
				t.Errorf("same key %d: %v", i, err)
				return
			}
			same[i] = ep.Number
		})
	}
	wg.Wait()
	for _, n := range same {
		if n != racers+1 {
			t.Fatalf("one video is one episode, number %d, got %v", racers+1, same)
		}
	}
}

func TestAPersonKeepsOnlySoManySeries(t *testing.T) {
	store, owner, _ := seriesPeople(t)
	ctx := t.Context()
	for range series.MaxSeries {
		if _, err := store.Create(ctx, owner, series.Series{Name: "S", Look: "Ada", AspectRatio: "9:16"}); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := store.Create(ctx, owner, series.Series{Name: "One more", Look: "Ada", AspectRatio: "9:16"}); !errors.Is(err, series.ErrFull) {
		t.Fatalf("series %d was accepted: %v", series.MaxSeries+1, err)
	}
}
