package media

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/storage"
)

// signer gives every signature a new address, the way real storage does.
type signer struct {
	fakeStorage
	calls *int
}

func (s signer) SignedURLs(_ context.Context, _ string, paths []string, _ time.Duration) (map[string]string, error) {
	*s.calls++
	out := map[string]string{}
	for _, p := range paths {
		out[p] = fmt.Sprintf("https://files.example/%s?token=%d", p, *s.calls)
	}
	return out, nil
}

func TestManyFilesAreLinkedWithOneReadAndOneSigningAndKeepTheirAddress(t *testing.T) {
	calls := 0
	store := &memStore{items: map[string]Item{}}
	svc := NewService(store, signer{fakeStorage{stat: storage.Info{Size: 1}}, &calls}, fakeFetcher{})
	var ids []string
	for i := range 40 {
		id := fmt.Sprintf("f%d", i)
		store.items[id] = Item{ID: id, UserID: "u1", Path: "u1/" + id + ".jpg", Ready: true}
		ids = append(ids, id)
	}
	store.items["theirs"] = Item{ID: "theirs", UserID: "u2", Path: "u2/x.jpg", Ready: true}
	store.items["half"] = Item{ID: "half", UserID: "u1", Path: "u1/half.jpg"}

	first := svc.ViewLinks(context.Background(), "u1", append(ids, "theirs", "half"))
	if len(first) != 40 || store.batches != 1 || calls != 1 {
		t.Fatalf("%d links, %d reads, %d signings; want 40, 1, 1", len(first), store.batches, calls)
	}
	again := svc.ViewLinks(context.Background(), "u1", ids)
	if calls != 1 || again["f3"] != first["f3"] {
		t.Fatalf("the same picture got a new address, so the browser downloads it again: %v then %v", first["f3"], again["f3"])
	}
	if got := svc.ViewLinks(context.Background(), "u2", ids); len(got) != 0 {
		t.Fatalf("a stranger was given a remembered link: %v", got)
	}
}

func TestALinkIsHandedOutAgainOnlyWhileItHasTwentyMinutesLeft(t *testing.T) {
	var kept keptLinks
	now := time.Now()
	kept.put("p", Link{URL: "u", ExpiresAt: now.Add(viewTTL)}, now)
	if _, ok := kept.get("p", now.Add(9*time.Minute)); !ok {
		t.Fatal("a nine minute old link is still good")
	}
	if _, ok := kept.get("p", now.Add(11*time.Minute)); ok {
		t.Fatal("the browser would hold this link past its end")
	}
}
