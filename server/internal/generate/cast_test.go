package generate

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/media"
)

type memoryCast struct {
	mu    sync.Mutex
	saved map[string]SavedSheet
	fail  error
}

func (m *memoryCast) Find(_ context.Context, userID, key string) (SavedSheet, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.fail != nil {
		return SavedSheet{}, false, m.fail
	}
	s, ok := m.saved[userID+key]
	return s, ok, nil
}

func (m *memoryCast) Save(_ context.Context, userID, key string, s SavedSheet) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.saved == nil {
		m.saved = map[string]SavedSheet{}
	}
	m.saved[userID+key] = s
	return nil
}

func sheetWhenReady(t *testing.T, h *HeroPhotos, user, look string) Sheet {
	t.Helper()
	for range 500 {
		sheet, err := h.Sheet(context.Background(), user, look, "9:16", true)
		if errors.Is(err, ErrHeroDrawing) {
			time.Sleep(2 * time.Millisecond)
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		return sheet
	}
	t.Fatal("the sheet never came")
	return Sheet{}
}

func castPhotos(tasks Tasks, cast SheetStore, now func() time.Time) *HeroPhotos {
	return &HeroPhotos{Tasks: tasks, Cast: cast, Now: now, Enabled: func(context.Context) bool { return true }, PollEvery: time.Millisecond}
}

func TestARestartKeepsTheSameFace(t *testing.T) {
	cast, look := &memoryCast{}, "Mei, late 20s, navy blazer, bright show flat"
	before := &heroTasks{}
	first := sheetWhenReady(t, castPhotos(before, cast, nil), "user-1", look)

	after := &heroTasks{}
	restarted := castPhotos(after, cast, nil)
	second := sheetWhenReady(t, restarted, "user-1", look)
	if second != first || first.Portrait == "" {
		t.Fatalf("after a restart the person is the same: %+v then %+v", first, second)
	}
	if n := after.created.Load(); n != 0 {
		t.Fatalf("a saved face is never drawn again, drew %d", n)
	}
	sheetWhenReady(t, restarted, "user-2", look)
	if n := after.created.Load(); n != 2 {
		t.Fatalf("one person's saved face is never handed to another, who gets their own drawn: drew %d", n)
	}
}

func TestASavedFaceKieNoLongerHoldsIsDrawnAgain(t *testing.T) {
	cast, look := &memoryCast{}, "Mei, late 20s, navy blazer, bright show flat"
	now := time.Now()
	first := sheetWhenReady(t, castPhotos(&heroTasks{}, cast, func() time.Time { return now }), "user-1", look)

	later := &heroTasks{}
	sheet := sheetWhenReady(t, castPhotos(later, cast, func() time.Time { return now.Add(castKeep + time.Hour) }), "user-1", look)
	if later.created.Load() == 0 || sheet.Scene == "" {
		t.Fatalf("a face whose files are gone is drawn again, got %+v after %+v", sheet, first)
	}
}

func TestACastThatCannotBeReadStillDrawsAFace(t *testing.T) {
	tasks := &heroTasks{}
	sheet := sheetWhenReady(t, castPhotos(tasks, &memoryCast{fail: errors.New("database down")}, nil), "user-1", "Mei in a flat")
	if sheet.Scene == "" || tasks.created.Load() == 0 {
		t.Fatal("a database problem must not stop the video")
	}
}

type ownCopies struct {
	mu      sync.Mutex
	adopted map[string]string
	gone    bool
}

func (o *ownCopies) AdoptPicture(_ context.Context, userID, sourceURL, _ string) (media.Descriptor, error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if o.adopted == nil {
		o.adopted = map[string]string{}
	}
	id := fmt.Sprintf("media-%d", len(o.adopted)+1)
	o.adopted[userID+"/"+id] = sourceURL
	return media.Descriptor{ID: id, Kind: media.KindImage}, nil
}

func (o *ownCopies) Load(_ context.Context, userID, id string, _ int64) ([]byte, string, error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	source, ok := o.adopted[userID+"/"+id]
	if !ok || o.gone {
		return nil, "", media.ErrNotFound
	}
	return []byte(source), "image/jpeg", nil
}

type rehost struct{ sent atomic.Int32 }

func (r *rehost) Upload(_ context.Context, name, _ string, data []byte) (string, error) {
	r.sent.Add(1)
	return "https://kie.example/rehosted/" + name + "?from=" + string(data), nil
}

func TestADrawnFaceIsCopiedIntoOurOwnStorage(t *testing.T) {
	cast, copies := &memoryCast{}, &ownCopies{}
	photos := castPhotos(&heroTasks{}, cast, nil)
	photos.Copies, photos.Uploader = copies, &rehost{}
	look := "Mei, late 20s, navy blazer, bright show flat"
	sheetWhenReady(t, photos, "user-1", look)

	saved, found, _ := cast.Find(context.Background(), "user-1", castKey(look, "9:16", true))
	if !found || saved.SceneMediaID == "" || saved.PortraitMediaID == "" || saved.SceneMediaID == saved.PortraitMediaID {
		t.Fatalf("both pictures are kept as the person's own files: %+v", saved)
	}
	if saved.Name != "Mei" {
		t.Fatalf("a cast member starts with a name taken from the look, got %q", saved.Name)
	}
}

func TestAnOldFaceComesBackFromOurCopyNotANewDrawing(t *testing.T) {
	cast, copies, look := &memoryCast{}, &ownCopies{}, "Mei, late 20s, navy blazer, bright show flat"
	now := time.Now()
	first := castPhotos(&heroTasks{}, cast, func() time.Time { return now })
	first.Copies, first.Uploader = copies, &rehost{}
	drawn := sheetWhenReady(t, first, "user-1", look)

	tasks, uploads := &heroTasks{}, &rehost{}
	months := castPhotos(tasks, cast, func() time.Time { return now.Add(90 * 24 * time.Hour) })
	months.Copies, months.Uploader = copies, uploads
	sheet := sheetWhenReady(t, months, "user-1", look)
	if tasks.created.Load() != 0 {
		t.Fatal("a kept face is never drawn again, however old")
	}
	if uploads.sent.Load() != 2 || !strings.HasSuffix(sheet.Scene, "?from="+drawn.Scene) || !strings.HasSuffix(sheet.Portrait, "?from="+drawn.Portrait) {
		t.Fatalf("the same two pictures are sent to KIE again: %+v", sheet)
	}
	saved, _, _ := cast.Find(context.Background(), "user-1", castKey(look, "9:16", true))
	if saved.Sheet != sheet || !saved.LinksUntil.After(now.Add(90*24*time.Hour)) {
		t.Fatalf("the new links are saved for the next video: %+v", saved)
	}
}

func TestAFaceWhoseCopyIsGoneIsDrawnAgain(t *testing.T) {
	cast, copies, look := &memoryCast{}, &ownCopies{}, "Mei, late 20s, navy blazer, bright show flat"
	now := time.Now()
	first := castPhotos(&heroTasks{}, cast, func() time.Time { return now })
	first.Copies, first.Uploader = copies, &rehost{}
	sheetWhenReady(t, first, "user-1", look)

	copies.gone = true
	tasks := &heroTasks{}
	later := castPhotos(tasks, cast, func() time.Time { return now.Add(90 * 24 * time.Hour) })
	later.Copies, later.Uploader = copies, &rehost{}
	if sheet := sheetWhenReady(t, later, "user-1", look); sheet.Scene == "" || tasks.created.Load() == 0 {
		t.Fatalf("a lost copy must not leave the video without a face: %+v", sheet)
	}
}

func TestLookingUpAKnownFaceNeverDrawsOne(t *testing.T) {
	tasks := &heroTasks{}
	h := stillsOn(tasks, nil)
	if _, ok := h.Known(context.Background(), "user-1", "Ada in her bakery", "9:16"); ok || tasks.created.Load() != 0 {
		t.Fatalf("an unknown look was reported or drawn (%d drawings)", tasks.created.Load())
	}
	cast := &memoryCast{}
	h.Cast = cast
	sheet := sheetWhenReady(t, h, "user-1", "Ada in her bakery")
	drawn := tasks.created.Load()
	known, ok := h.Known(context.Background(), "user-1", "Ada in her bakery", "9:16")
	if !ok || known.Portrait != sheet.Portrait || tasks.created.Load() != drawn {
		t.Fatalf("the drawn face is known without drawing again: %+v ok=%v", known, ok)
	}
	if _, ok := h.Known(context.Background(), "user-2", "Ada in her bakery", "9:16"); ok {
		t.Fatal("one person's cast was shown to another")
	}
}
