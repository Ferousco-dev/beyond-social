package database

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/Ferousco-dev/beyond-social/server/internal/discovery"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

func TestAFewEmptySearchesDoNotUseUpTheDay(t *testing.T) {
	pool := testPool(t)
	ctx, user, store := context.Background(), uuid.NewString(), NewDiscoveryStore(pool)
	search := func(videos ...video.Video) {
		t.Helper()
		d, err := store.Create(ctx, discovery.Discovery{UserID: user, Platform: video.TikTok, Kind: discovery.KindSearch, Query: "cup", RequestedLimit: 10, Status: discovery.StatusQueued})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := store.Complete(ctx, d.ID, videos); err != nil {
			t.Fatal(err)
		}
	}
	used := func(want int) {
		t.Helper()
		if n, err := NewEntitlementCounter(pool).Searches(ctx, user, time.Now().Add(-time.Hour)); err != nil || n != want {
			t.Fatalf("used %d, want %d: %v", n, want, err)
		}
	}
	used(0)
	search(video.Video{Platform: video.TikTok, SourceID: "1", PageURL: "https://www.tiktok.com/@a/video/1", Hashtags: []string{}, DiscoveredAt: time.Now()})
	for range freeEmpty {
		search()
	}
	used(1)
	search()
	used(2)
}
