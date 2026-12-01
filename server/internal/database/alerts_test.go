package database

import (
	"context"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
)

func TestAnAlertCountsEveryOccurrenceItStandsFor(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewAlertStore(pool)

	first, notify, err := store.Record(ctx, alerts.Alert{Kind: "quota", Provider: "kie", Message: "low"})
	if err != nil || first.Count != 1 || !notify {
		t.Fatalf("a provider alert with no count is one occurrence and is announced: %+v %v %v", first, notify, err)
	}
	crash, _, err := store.Record(ctx, alerts.Alert{Kind: alerts.KindServerError, Provider: "GET /x", Message: "boom", Count: 3})
	if err != nil || crash.Count != 3 {
		t.Fatalf("a new crash alert standing for 3 occurrences: %+v %v", crash, err)
	}
	again, notify, err := store.Record(ctx, alerts.Alert{Kind: alerts.KindServerError, Provider: "GET /x", Message: "boom", Count: 50})
	if err != nil || again.Count != 53 || notify {
		t.Fatalf("repeats add what they stand for and are not announced again within the hour: %+v %v %v", again, notify, err)
	}
	more, _, err := store.Record(ctx, alerts.Alert{Kind: "quota", Provider: "kie", Message: "low"})
	if err != nil || more.Count != 2 {
		t.Fatalf("a repeat provider alert still counts one: %+v %v", more, err)
	}
}
