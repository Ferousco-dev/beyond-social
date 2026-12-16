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
		t.Fatalf("repeats add what they stand for and are not announced again within the day: %+v %v %v", again, notify, err)
	}
	more, _, err := store.Record(ctx, alerts.Alert{Kind: "quota", Provider: "kie", Message: "low"})
	if err != nil || more.Count != 2 {
		t.Fatalf("a repeat provider alert still counts one: %+v %v", more, err)
	}
}

func TestAnAlertEmailsAtMostOnceADay(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewAlertStore(pool)
	kie := alerts.Alert{Kind: "quota", Provider: "kie", Message: "low"}

	first, notify, err := store.Record(ctx, kie)
	if err != nil || !notify {
		t.Fatalf("the first time is announced: %v %v", notify, err)
	}
	if _, err := pool.Exec(ctx, `update public.admin_alerts set notified_at = now() - interval '2 hours' where id = $1`, first.ID); err != nil {
		t.Fatal(err)
	}
	if _, notify, _ := store.Record(ctx, kie); notify {
		t.Fatal("two hours later the same problem is not emailed again")
	}
	if _, err := store.ResolveProvider(ctx, "kie"); err != nil {
		t.Fatal(err)
	}
	if _, notify, _ := store.Record(ctx, kie); notify {
		t.Fatal("a problem that closed by itself and came back the same day is not emailed again")
	}
	if _, err := pool.Exec(ctx, `update public.admin_alerts set notified_at = now() - interval '25 hours' where kind = 'quota' and provider = 'kie'`); err != nil {
		t.Fatal(err)
	}
	if _, notify, _ := store.Record(ctx, kie); !notify {
		t.Fatal("a problem still open after a day gets one reminder")
	}
	if _, notify, _ := store.Record(ctx, alerts.Alert{Kind: "auth", Provider: "kie", Message: "bad key"}); !notify {
		t.Fatal("a different problem is announced at once")
	}
}
