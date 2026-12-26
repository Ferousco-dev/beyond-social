package database

import (
	"context"
	"testing"

	"github.com/google/uuid"
)

func TestAWeekIsPlannedFromOwnPlacesNeverPeopleOrStrangers(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	owner, stranger := uuid.NewString(), uuid.NewString()
	for _, id := range []string{owner, stranger} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "P"); err != nil {
			t.Fatal(err)
		}
	}
	save := func(user, name, about string, assets ...[2]string) {
		t.Helper()
		var group string
		if err := pool.QueryRow(ctx, `insert into public.library_groups (user_id, name, about) values ($1, $2, $3) returning id::text`, user, name, about).Scan(&group); err != nil {
			t.Fatal(err)
		}
		for at, asset := range assets {
			var media string
			if err := pool.QueryRow(ctx, `insert into public.media (user_id, kind, name, mime_type, size_bytes, path) values ($1, 'image', 'a.png', 'image/png', 5, $2) returning id::text`, user, user+"/"+uuid.NewString()).Scan(&media); err != nil {
				t.Fatal(err)
			}
			if _, err := pool.Exec(ctx, `insert into public.library_assets (user_id, kind, label, media_id, group_id, consent_at, created_at) values ($1, $2, $3, $4, $5, now(), now() + make_interval(secs => $6))`, user, asset[0], asset[1], media, group, at); err != nil {
				t.Fatal(err)
			}
		}
	}
	save(owner, "Sunny Apartment", "Tall windows", [2]string{"face", "Daniel"}, [2]string{"environment", "Lounge"}, [2]string{"environment", "Kitchen"})
	save(owner, "Me", "", [2]string{"face", "Grace"}, [2]string{"voice", "Daniel"})
	save(stranger, "Someone else's home", "", [2]string{"environment", "Hall"})

	saved, err := NewWeekPlanAssets(pool).Saved(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	if len(saved) != 1 || saved[0] != "Sunny Apartment (Tall windows): Lounge, Kitchen" {
		t.Fatalf("only the owner's places, with their rooms: %q", saved)
	}
}
