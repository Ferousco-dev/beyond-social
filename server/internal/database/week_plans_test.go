package database

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/Ferousco-dev/beyond-social/server/internal/discovery"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
	"github.com/Ferousco-dev/beyond-social/server/internal/weekplan"
)

func TestAWeekKeepsTheFirstPlanSaved(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewWeekPlanStore(pool)
	user := uuid.NewString()

	if _, ok, err := store.Get(ctx, user, "2026-W49"); err != nil || ok {
		t.Fatalf("no plan yet: %v %v", ok, err)
	}
	first := weekplan.Plan{Week: "2026-W49", Ideas: []weekplan.Idea{{Title: "a", Idea: "first", Why: "x", Day: "Monday"}}, CreatedAt: time.Now().UTC()}
	if _, kept, err := store.Save(ctx, user, first); err != nil || !kept {
		t.Fatalf("the first plan is kept: %v %v", kept, err)
	}
	second := first
	second.Ideas = []weekplan.Idea{{Title: "b", Idea: "second", Why: "y", Day: "Friday"}}
	saved, kept, err := store.Save(ctx, user, second)
	if err != nil || kept || len(saved.Ideas) != 1 || saved.Ideas[0].Idea != "first" {
		t.Fatalf("a second plan in the same week keeps the first and says so: %+v %v %v", saved, kept, err)
	}
}

func TestANewIndustryTakesThePlaceOfTheOldPlan(t *testing.T) {
	store := NewWeekPlanStore(testPool(t))
	ctx, user := context.Background(), uuid.NewString()
	for i, industry := range []string{"", "Real estate", "Education"} {
		plan := weekplan.Plan{Week: "2026-W49", Ideas: []weekplan.Idea{{Idea: industry, Day: "Monday", Industry: industry}}, CreatedAt: time.Now().UTC()}
		if saved, kept, err := store.Save(ctx, user, plan); err != nil || !kept || saved.Ideas[0].Idea != industry {
			t.Fatalf("%d: %+v %v %v", i, saved, kept, err)
		}
	}
}

func TestSharedSearchesAreOneForEveryoneAndCappedForEach(t *testing.T) {
	pool := testPool(t)
	store := NewDiscoveryStore(pool)
	ctx, user := context.Background(), uuid.NewString()
	ask := func(who, name string) error {
		_, err := store.Share(ctx, discovery.Discovery{ID: uuid.NewSHA1(uuid.NameSpaceURL, []byte(name)).String(), UserID: who, Platform: video.TikTok, Kind: discovery.KindSearch, Query: name, RequestedLimit: 12})
		return err
	}
	for _, name := range []string{"one", "one", "two", "three"} {
		if err := ask(user, name); err != nil {
			t.Fatal(err)
		}
	}
	if err := ask(user, "four"); err == nil {
		t.Fatal("a fourth new industry in a week is not searched")
	}
	if err := ask(uuid.NewString(), "one"); err != nil {
		t.Fatalf("anyone can read one already there: %v", err)
	}
	var rows int
	if err := pool.QueryRow(ctx, `select count(*) from public.discoveries`).Scan(&rows); err != nil || rows != 3 {
		t.Fatalf("one search each: %d %v", rows, err)
	}
	if n, err := NewEntitlementCounter(pool).Searches(ctx, user, time.Now().Add(-time.Hour)); err != nil || n != 0 {
		t.Fatalf("they do not use up the person's own searches: %d %v", n, err)
	}
}
