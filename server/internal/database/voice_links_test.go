package database

import (
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/voicelink"
	"github.com/google/uuid"
)

func voiceLinkOwner(t *testing.T) (*voicelink.Service, string, string) {
	t.Helper()
	pool := testPool(t)
	user, other := uuid.NewString(), uuid.NewString()
	for _, id := range []string{user, other} {
		if _, err := NewProfileStore(pool).Ensure(t.Context(), id, id+"@example.com", "P"); err != nil {
			t.Fatal(err)
		}
	}
	return voicelink.NewService(NewVoiceLinkStore(pool)), user, other
}

func TestVoiceLinkWorksOnceForItsOwnerOnly(t *testing.T) {
	links, user, other := voiceLinkOwner(t)
	ctx := t.Context()
	link, secret, err := links.Create(ctx, user, "Ada, phone")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := links.Get(ctx, other, link.ID); !errors.Is(err, voicelink.ErrNotFound) {
		t.Fatalf("another person cannot see the link: %v", err)
	}
	if open, err := links.Open(ctx, secret); err != nil || open.UserID != user {
		t.Fatalf("the secret opens the owner's link: %+v %v", open, err)
	}
	if _, err := links.Open(ctx, secret[:len(secret)-2]+"AA"); !errors.Is(err, voicelink.ErrGone) {
		t.Fatalf("a wrong secret opens nothing: %v", err)
	}
	claimed, err := links.Claim(ctx, secret)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := links.Claim(ctx, secret); !errors.Is(err, voicelink.ErrGone) {
		t.Fatalf("a spent link cannot be used again: %v", err)
	}
	if _, err := links.Open(ctx, secret); !errors.Is(err, voicelink.ErrGone) {
		t.Fatalf("a spent link no longer opens: %v", err)
	}
	asset := uuid.NewString()
	if err := links.Attach(ctx, claimed.ID, asset); err != nil {
		t.Fatal(err)
	}
	got, err := links.Get(ctx, user, link.ID)
	if err != nil || got.State(time.Now()) != "done" || got.AssetID != asset {
		t.Fatalf("the owner sees the finished voice: %+v %v", got, err)
	}
}

func TestVoiceLinkExpiresAfterTenMinutes(t *testing.T) {
	links, user, _ := voiceLinkOwner(t)
	ctx := t.Context()
	_, secret, err := links.Create(ctx, user, "Ada")
	if err != nil {
		t.Fatal(err)
	}
	later := time.Now().Add(voicelink.Life + time.Second)
	links.WithClock(func() time.Time { return later })
	if _, err := links.Open(ctx, secret); !errors.Is(err, voicelink.ErrGone) {
		t.Fatalf("an old link does not open: %v", err)
	}
	if _, err := links.Claim(ctx, secret); !errors.Is(err, voicelink.ErrGone) {
		t.Fatalf("an old link cannot be spent: %v", err)
	}
}

func TestVoiceLinkHasOneWinnerWhenManyFinishAtOnce(t *testing.T) {
	links, user, _ := voiceLinkOwner(t)
	_, secret, err := links.Create(t.Context(), user, "Ada")
	if err != nil {
		t.Fatal(err)
	}
	var wins, losses atomic.Int32
	var wg sync.WaitGroup
	start := make(chan struct{})
	for range 25 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			if _, err := links.Claim(t.Context(), secret); err == nil {
				wins.Add(1)
			} else if errors.Is(err, voicelink.ErrGone) {
				losses.Add(1)
			}
		}()
	}
	close(start)
	wg.Wait()
	if wins.Load() != 1 || losses.Load() != 24 {
		t.Fatalf("exactly one finish wins: %d won, %d lost", wins.Load(), losses.Load())
	}
}

func TestVoiceLinksAreCappedPerPerson(t *testing.T) {
	links, user, _ := voiceLinkOwner(t)
	for range voicelink.MaxOpen {
		if _, _, err := links.Create(t.Context(), user, "Ada"); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, err := links.Create(t.Context(), user, "Ada"); !errors.Is(err, voicelink.ErrTooMany) {
		t.Fatalf("a sixth open link is refused: %v", err)
	}
}
