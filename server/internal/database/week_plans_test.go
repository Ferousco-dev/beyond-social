package database

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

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
