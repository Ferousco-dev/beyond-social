package media

import (
	"errors"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/storage"
)

func TestAFigureIsKeptOnceForItsOwnerAndARealVideoIsNeverSentInItsPlace(t *testing.T) {
	const video = "10000000-0000-4000-8000-000000000009"
	svc, store := newSvc(storage.Info{}, nil)
	store.items[video] = Item{ID: video, UserID: "u1", Kind: KindVideo, MIME: "video/mp4", Path: "u1/" + video + ".mp4", Ready: true, Size: 9}

	if _, err := svc.Moves(t.Context(), "u1", video); !errors.Is(err, ErrNotFound) {
		t.Fatalf("nothing is drawn yet: %v", err)
	}
	if _, err := svc.KeepMoves(t.Context(), "u2", video, testMP4); !errors.Is(err, ErrNotFound) {
		t.Fatalf("someone else's video was read: %v", err)
	}
	for name, item := range map[string]Item{
		"a photo":            {Kind: KindImage, Ready: true},
		"an unfinished file": {Kind: KindVideo},
	} {
		item.ID, item.UserID = "10000000-0000-4000-8000-000000000008", "u1"
		store.items[item.ID] = item
		if _, err := svc.KeepMoves(t.Context(), "u1", item.ID, testMP4); !errors.Is(err, ErrNotFound) {
			t.Fatalf("%s was taken as a reference: %v", name, err)
		}
		delete(store.items, item.ID)
	}
	first, err := svc.KeepMoves(t.Context(), "u1", video, testMP4)
	if err != nil {
		t.Fatal(err)
	}
	again, err := svc.KeepMoves(t.Context(), "u1", video, testMP4)
	if err != nil || again.ID != first.ID || len(store.items) != 2 {
		t.Fatalf("drawn twice: %+v %v, %d files", again, err, len(store.items))
	}
	if _, _, err := svc.LoadMoves(t.Context(), "u1", first.ID, 1<<20); err != nil {
		t.Fatal(err)
	}
	if _, _, err := svc.LoadMoves(t.Context(), "u2", first.ID, 1<<20); !errors.Is(err, ErrNotFound) {
		t.Fatalf("someone else's figure: %v", err)
	}
	if _, _, err := svc.LoadMoves(t.Context(), "u1", video, 1<<20); !errors.Is(err, ErrUnsupported) {
		t.Fatalf("a real video, face and all, would have been sent: %v", err)
	}
}
