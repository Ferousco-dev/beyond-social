package database

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
)

func referenceOf(groups []assetlib.Group, id string) string {
	for _, g := range groups {
		if g.ID == id && g.Reference != nil {
			return g.Reference.Key
		}
	}
	return ""
}

func TestTheFirstReferenceIsSharedAndTheNextBelongsToItsAsset(t *testing.T) {
	pool := testPool(t)
	ctx := t.Context()
	store := NewAssetLibraryStore(pool)
	user, other := uuid.NewString(), uuid.NewString()
	for _, id := range []string{user, other} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id+"@example.com", "P"); err != nil {
			t.Fatal(err)
		}
	}
	person, err := NewOnboardingStore(pool).SavePerson(ctx, user, "Ada", "+6500000000")
	if err != nil {
		t.Fatal(err)
	}
	home, _ := store.CreateGroup(ctx, user, "Home", "")
	flat, _ := store.CreateGroup(ctx, user, "Flat", "")
	ref := func(key string) assetlib.Reference {
		return assetlib.Reference{URL: "https://www.tiktok.com/@a/video/1", Key: key}
	}

	if _, err := store.SaveReference(ctx, other, home.ID, ref("stolen-key")); !errors.Is(err, assetlib.ErrGroupNotFound) {
		t.Fatalf("someone else must not save on my asset: %v", err)
	}
	theirs, err := NewMediaStore(pool).Create(ctx, media.Item{ID: uuid.NewString(), UserID: other, Kind: media.KindVideo, Name: "a.mp4", MIME: "video/mp4", Size: 1, Path: other + "/a.mp4"})
	if err != nil {
		t.Fatal(err)
	}
	stolen := ref("first-key")
	stolen.MediaID = theirs.ID
	if _, err := store.SaveReference(ctx, user, home.ID, stolen); !errors.Is(err, assetlib.ErrNotFound) {
		t.Fatalf("someone else's file must not be saved: %v", err)
	}

	var wait sync.WaitGroup
	for id, key := range map[string]string{home.ID: "racer-one", flat.ID: "racer-two"} {
		wait.Go(func() {
			if _, err := store.SaveReference(context.WithoutCancel(ctx), user, id, ref(key)); err != nil {
				t.Error(err)
			}
		})
	}
	wait.Wait()
	groups, err := store.ListGroups(ctx, user)
	if err != nil || referenceOf(groups, person) == "" || (referenceOf(groups, home.ID) == "") == (referenceOf(groups, flat.ID) == "") {
		t.Fatalf("of two first saves exactly one is shared and the other is kept on its asset: %+v %v", groups, err)
	}

	if off, err := store.ShareReference(ctx, user, home.ID, false); err != nil || off.SharedReference {
		t.Fatalf("take the shared one off one asset: %+v %v", off, err)
	}
	if _, err := store.ShareReference(ctx, other, home.ID, true); !errors.Is(err, assetlib.ErrGroupNotFound) {
		t.Fatalf("someone else must not change my asset: %v", err)
	}
	if _, err := store.RemoveReference(ctx, other, person); !errors.Is(err, assetlib.ErrGroupNotFound) {
		t.Fatalf("someone else must not remove my reference: %v", err)
	}
	if gone, err := store.RemoveReference(ctx, user, person); err != nil || gone.Reference != nil {
		t.Fatalf("remove: %+v %v", gone, err)
	}
	groups, err = store.SaveReference(ctx, user, home.ID, ref("shared-again"))
	if err != nil || referenceOf(groups, person) != "shared-again" {
		t.Fatalf("with nothing shared the next one is shared: %+v %v", groups, err)
	}
	for _, g := range groups {
		if g.ID == home.ID && !g.SharedReference {
			t.Fatal("the asset it was added on must show it")
		}
	}
}

func TestACopySavedOnAnAssetIsNotCleanedUp(t *testing.T) {
	pool := testPool(t)
	ctx := t.Context()
	store, purges := NewAssetLibraryStore(pool), NewPurgeStore(pool)
	user, job, copied := uuid.NewString(), uuid.NewString(), uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(ctx, user, user+"@example.com", "P"); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.jobs (id, user_id, job_type, status, input) values ($1, $2, 'video_fetch', 'completed', '{}')`, job, user); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.media (id, user_id, kind, name, mime_type, size_bytes, path, source_job_id, created_at) values ($1, $2, 'video', 'a', 'video/mp4', 1, $3, $4, now() - interval '3 days')`, copied, user, user+"/"+copied, job); err != nil {
		t.Fatal(err)
	}
	expired := func() bool {
		list, err := purges.ExpiredCopies(ctx, time.Now().Add(-24*time.Hour), 500)
		if err != nil {
			t.Fatal(err)
		}
		for _, c := range list {
			if c.ID == copied {
				return true
			}
		}
		return false
	}
	if !expired() {
		t.Fatal("an old copy nobody saved is cleaned up")
	}
	home, _ := store.CreateGroup(ctx, user, "Home", "")
	if _, err := store.SaveReference(ctx, user, home.ID, assetlib.Reference{URL: "https://www.tiktok.com/@a/video/1", Key: "saved-key", MediaID: copied}); err != nil {
		t.Fatal(err)
	}
	if expired() {
		t.Fatal("a copy saved on an asset was cleaned up")
	}
	if _, err := store.RemoveReference(ctx, user, home.ID); err != nil {
		t.Fatal(err)
	}
	if !expired() {
		t.Fatal("once it is off the asset it is cleaned up again")
	}
}
