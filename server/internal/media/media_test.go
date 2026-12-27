package media

import (
	"context"
	"errors"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/storage"
)

type memStore struct {
	items   map[string]Item
	batches int
}

func (m *memStore) Create(_ context.Context, i Item) (Item, error) { m.items[i.ID] = i; return i, nil }
func (m *memStore) Get(_ context.Context, userID, id string) (Item, error) {
	i, ok := m.items[id]
	if !ok || i.UserID != userID {
		return Item{}, ErrNotFound
	}
	return i, nil
}
func (m *memStore) GetMany(_ context.Context, userID string, ids []string) ([]Item, error) {
	m.batches++
	var out []Item
	for _, id := range ids {
		if i, ok := m.items[id]; ok && i.UserID == userID {
			out = append(out, i)
		}
	}
	return out, nil
}
func (m *memStore) FindByJob(_ context.Context, userID, jobID string) (Item, bool, error) {
	for _, i := range m.items {
		if i.UserID == userID && i.SourceJobID == jobID && i.Ready {
			return i, true, nil
		}
	}
	return Item{}, false, nil
}
func (m *memStore) MarkReady(_ context.Context, id string, size int64) error {
	i := m.items[id]
	i.Ready, i.Size = true, size
	m.items[id] = i
	return nil
}

type fakeStorage struct {
	stat storage.Info
	err  error
}

func (f fakeStorage) SignedUploadToken(_ context.Context, _, p string) (string, error) {
	return "tok-" + p, nil
}
func (f fakeStorage) Stat(context.Context, string, string) (storage.Info, error) {
	return f.stat, f.err
}
func (f fakeStorage) Upload(context.Context, string, string, string, []byte) error { return nil }
func (f fakeStorage) SignedURL(_ context.Context, _, p string, _ time.Duration) (string, error) {
	return "https://files.example/" + p, nil
}

func (f fakeStorage) SignedURLs(ctx context.Context, bucket string, paths []string, ttl time.Duration) (map[string]string, error) {
	out := map[string]string{}
	for _, p := range paths {
		out[p], _ = f.SignedURL(ctx, bucket, p, ttl)
	}
	return out, nil
}

type fakeFetcher struct{ data []byte }

func (f fakeFetcher) Fetch(context.Context, string, int64) ([]byte, error) { return f.data, nil }

func newSvc(info storage.Info, err error) (*Service, *memStore) {
	st := &memStore{items: map[string]Item{}}
	return NewService(st, fakeStorage{stat: info, err: err}, fakeFetcher{data: testMP4}), st
}

// testMP4 starts like a real MP4 file.
var testMP4 = append([]byte{0, 0, 0, 24}, []byte("ftypmp42xxxxxxxxxxxxxxxx")...)

func TestRequestUploadChoosesThePathAndChecksTypeAndSize(t *testing.T) {
	svc, st := newSvc(storage.Info{}, nil)
	ctx := context.Background()
	slot, err := svc.RequestUpload(ctx, "u1", `C:\fakepath\My Photo.JPG`, "image/JPEG", 2<<20)
	if err != nil || !strings.HasPrefix(slot.Path, "u1/") || !strings.HasSuffix(slot.Path, ".jpg") || slot.Token == "" {
		t.Fatalf("slot = %+v err=%v", slot, err)
	}
	if got := st.items[slot.ID]; got.Name != "My Photo.JPG" || got.Kind != KindImage || got.Ready {
		t.Fatalf("stored = %+v", got)
	}
	for name, tc := range map[string]struct {
		mime string
		size int64
		want error
	}{
		"gif is not allowed":    {"image/gif", 1000, ErrUnsupported},
		"script is not allowed": {"text/html", 1000, ErrUnsupported},
		"picture too big":       {"image/png", 11 << 20, ErrTooLarge},
		"audio too big":         {"audio/mpeg", 26 << 20, ErrTooLarge},
		"video too big":         {"video/mp4", 101 << 20, ErrTooLarge},
		"empty":                 {"image/png", 0, ErrTooLarge},
	} {
		if _, err := svc.RequestUpload(ctx, "u1", "x", tc.mime, tc.size); !errors.Is(err, tc.want) {
			t.Errorf("%s: err = %v", name, err)
		}
	}
	if _, err := svc.RequestUpload(ctx, "u1", "  ", "image/png", 100); !errors.Is(err, ErrInvalid) {
		t.Errorf("blank name err = %v", err)
	}
}

func TestConfirmNeedsTheObjectInStorageAndWithinTheLimit(t *testing.T) {
	ctx := context.Background()
	svc, st := newSvc(storage.Info{Size: 1234}, nil)
	slot, _ := svc.RequestUpload(ctx, "u1", "a.png", "image/png", 2000)
	d, err := svc.Confirm(ctx, "u1", slot.ID)
	if err != nil || d.Size != 1234 || !st.items[slot.ID].Ready {
		t.Fatalf("confirm = %+v err=%v", d, err)
	}
	if _, err := svc.Confirm(ctx, "u2", slot.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("a stranger confirmed it: %v", err)
	}

	missing, _ := newSvc(storage.Info{}, storage.ErrNotFound)
	slot, _ = missing.RequestUpload(ctx, "u1", "a.png", "image/png", 2000)
	if _, err := missing.Confirm(ctx, "u1", slot.ID); !errors.Is(err, ErrNotUploaded) {
		t.Fatalf("not uploaded err = %v", err)
	}

	big, _ := newSvc(storage.Info{Size: 50 << 20}, nil)
	slot, _ = big.RequestUpload(ctx, "u1", "a.png", "image/png", 2000)
	if _, err := big.Confirm(ctx, "u1", slot.ID); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("a file larger than allowed was confirmed: %v", err)
	}
}

func TestConfirmRefusesAFileStoredUnderADifferentType(t *testing.T) {
	ctx := context.Background()
	svc, st := newSvc(storage.Info{Size: 100, ContentType: "text/html"}, nil)
	slot, _ := svc.RequestUpload(ctx, "u1", "song.mp3", "audio/mpeg", 100)
	if _, err := svc.Confirm(ctx, "u1", slot.ID); !errors.Is(err, ErrUnsupported) || st.items[slot.ID].Ready {
		t.Fatalf("a page stored as audio was confirmed: %v", err)
	}
	ok, _ := newSvc(storage.Info{Size: 100, ContentType: "audio/x-m4a"}, nil)
	slot, _ = ok.RequestUpload(ctx, "u1", "song.m4a", "audio/mp4", 100)
	if _, err := ok.Confirm(ctx, "u1", slot.ID); err != nil {
		t.Fatalf("an alias of the declared type was refused: %v", err)
	}
}

func TestResolveOnlyReturnsYourOwnFinishedFilesOnce(t *testing.T) {
	ctx := context.Background()
	svc, _ := newSvc(storage.Info{Size: 10}, nil)
	a, _ := svc.RequestUpload(ctx, "u1", "a.png", "image/png", 10)
	b, _ := svc.RequestUpload(ctx, "u1", "b.png", "image/png", 10)
	if _, err := svc.Resolve(ctx, "u1", []string{a.ID}); !errors.Is(err, ErrNotUploaded) {
		t.Fatalf("an unfinished upload was usable: %v", err)
	}
	_, _ = svc.Confirm(ctx, "u1", a.ID)
	_, _ = svc.Confirm(ctx, "u1", b.ID)
	if items, err := svc.Resolve(ctx, "u1", []string{a.ID, b.ID}); err != nil || len(items) != 2 || items[0].ID != a.ID {
		t.Fatalf("items = %+v err=%v", items, err)
	}
	if _, err := svc.Resolve(ctx, "u2", []string{a.ID}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("someone else's file: %v", err)
	}
	if _, err := svc.Resolve(ctx, "u1", []string{a.ID, a.ID}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("a repeated id: %v", err)
	}
	if _, err := svc.Resolve(ctx, "u1", []string{"1", "2", "3", "4", "5"}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("too many: %v", err)
	}
}

func TestLoadRefusesTooLargeAndStrangers(t *testing.T) {
	ctx := context.Background()
	svc, _ := newSvc(storage.Info{Size: 5 << 20}, nil)
	slot, _ := svc.RequestUpload(ctx, "u1", "a.mp4", "video/mp4", 5<<20)
	_, _ = svc.Confirm(ctx, "u1", slot.ID)
	if data, mime, err := svc.Load(ctx, "u1", slot.ID, 18<<20); err != nil || mime != "video/mp4" || string(data) != string(testMP4) {
		t.Fatalf("load = %q %q %v", data, mime, err)
	}
	if _, _, err := svc.Load(ctx, "u1", slot.ID, 1<<20); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("limit not enforced: %v", err)
	}
	if _, _, err := svc.Load(ctx, "u2", slot.ID, 18<<20); !errors.Is(err, ErrNotFound) {
		t.Fatalf("a stranger loaded it: %v", err)
	}
}

func TestAdoptVideoCopiesOnceAndOnlyRealVideo(t *testing.T) {
	mp4 := append([]byte{0, 0, 0, 24}, []byte("ftypmp42xxxxxxxxxxxxxxxx")...)
	st := &memStore{items: map[string]Item{}}
	svc := NewService(st, fakeStorage{}, fakeFetcher{data: mp4})
	ctx := context.Background()

	first, err := svc.AdoptVideo(ctx, "u1", "job-1", "https://cdn.example/v.mp4", "A dog")
	if err != nil || first.Kind != KindVideo || first.MIME != "video/mp4" || first.Name != "A dog" {
		t.Fatalf("adopt: %+v %v", first, err)
	}
	again, err := svc.AdoptVideo(ctx, "u1", "job-1", "https://cdn.example/v.mp4", "A dog")
	if err != nil || again.ID != first.ID || len(st.items) != 1 {
		t.Fatalf("adopting twice made another copy: %+v %v (%d)", again, err, len(st.items))
	}
	if other, err := svc.AdoptVideo(ctx, "u2", "job-1", "https://cdn.example/v.mp4", "x"); err != nil || other.ID == first.ID {
		t.Fatalf("another user got the first user's copy: %+v %v", other, err)
	}
	notVideo := NewService(&memStore{items: map[string]Item{}}, fakeStorage{}, fakeFetcher{data: []byte("<html>")})
	if _, err := notVideo.AdoptVideo(ctx, "u1", "job-2", "https://cdn.example/v", "x"); !errors.Is(err, ErrUnsupported) {
		t.Fatalf("a non-video was copied: %v", err)
	}
}

func TestViewLinksReturnsOnlyYourOwnFinishedFiles(t *testing.T) {
	ctx := context.Background()
	svc, _ := newSvc(storage.Info{Size: 10}, nil)
	mine, _ := svc.RequestUpload(ctx, "u1", "a.png", "image/png", 10)
	pending, _ := svc.RequestUpload(ctx, "u1", "b.png", "image/png", 10)
	theirs, _ := svc.RequestUpload(ctx, "u2", "c.png", "image/png", 10)
	for _, owner := range []struct{ user, id string }{{"u1", mine.ID}, {"u2", theirs.ID}} {
		if _, err := svc.Confirm(ctx, owner.user, owner.id); err != nil {
			t.Fatal(err)
		}
	}

	links := svc.ViewLinks(ctx, "u1", []string{mine.ID, pending.ID, theirs.ID, "not-a-file"})
	if len(links) != 1 || links[mine.ID].URL == "" {
		t.Fatalf("links = %+v, want only the one finished file of u1", links)
	}
	if !links[mine.ID].ExpiresAt.After(time.Now().Add(25 * time.Minute)) {
		t.Fatalf("link expires too soon: %v", links[mine.ID].ExpiresAt)
	}
}

type slowFetcher struct {
	data  []byte
	calls *atomic.Int32
}

func (f slowFetcher) Fetch(context.Context, string, int64) ([]byte, error) {
	f.calls.Add(1)
	time.Sleep(50 * time.Millisecond)
	return f.data, nil
}

func TestTwoRequestsForTheSameClipDownloadItOnce(t *testing.T) {
	mp4 := append([]byte{0, 0, 0, 24}, []byte("ftypmp42xxxxxxxxxxxxxxxx")...)
	var calls atomic.Int32
	st := &memStore{items: map[string]Item{}}
	svc := NewService(st, fakeStorage{}, slowFetcher{data: mp4, calls: &calls})
	var wg sync.WaitGroup
	ids := make([]string, 4)
	for i := range ids {
		wg.Add(1)
		go func() {
			defer wg.Done()
			d, err := svc.AdoptVideo(context.Background(), "u1", "job-1", "https://cdn.example/v.mp4", "x")
			if err != nil {
				t.Error(err)
			}
			ids[i] = d.ID
		}()
	}
	wg.Wait()
	if calls.Load() != 1 || len(st.items) != 1 {
		t.Fatalf("downloads=%d items=%d", calls.Load(), len(st.items))
	}
	for _, id := range ids {
		if id != ids[0] {
			t.Fatalf("callers got different copies: %v", ids)
		}
	}
}

func TestAdoptAudioCopiesOnceAndOnlyRealAudio(t *testing.T) {
	mp3 := append([]byte("ID3"), make([]byte, 64)...)
	st := &memStore{items: map[string]Item{}}
	svc := NewService(st, fakeStorage{}, fakeFetcher{data: mp3})
	ctx := context.Background()

	first, err := svc.AdoptAudio(ctx, "u1", "job-1", "https://cdn.example/v.mp3", "Voiceover")
	if err != nil || first.Kind != KindAudio || first.MIME != "audio/mpeg" {
		t.Fatalf("adopt: %+v %v", first, err)
	}
	again, err := svc.AdoptAudio(ctx, "u1", "job-1", "https://cdn.example/v.mp3", "Voiceover")
	if err != nil || again.ID != first.ID || len(st.items) != 1 {
		t.Fatalf("adopting twice made another copy: %+v %v (%d)", again, err, len(st.items))
	}
	if other, err := svc.AdoptAudio(ctx, "u2", "job-1", "https://cdn.example/v.mp3", "x"); err != nil || other.ID == first.ID {
		t.Fatalf("another user got the first user's copy: %+v %v", other, err)
	}
	notAudio := NewService(&memStore{items: map[string]Item{}}, fakeStorage{}, fakeFetcher{data: []byte("<html>")})
	if _, err := notAudio.AdoptAudio(ctx, "u1", "job-2", "https://cdn.example/v", "x"); !errors.Is(err, ErrUnsupported) {
		t.Fatalf("a non-audio file was copied: %v", err)
	}
}

func TestLoadRefusesBytesThatAreNotTheirKind(t *testing.T) {
	ctx := context.Background()
	page := []byte("<!doctype html><script>alert(1)</script>")
	png := []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
	cases := []struct {
		name, mime string
		data       []byte
		ok         bool
	}{
		{"a page named as a picture", "image/png", page, false},
		{"a page named as a video", "video/mp4", page, false},
		{"a real picture", "image/png", png, true},
		{"a real video", "video/mp4", testMP4, true},
	}
	for _, c := range cases {
		st := &memStore{items: map[string]Item{}}
		svc := NewService(st, fakeStorage{stat: storage.Info{Size: 100}}, fakeFetcher{data: c.data})
		slot, err := svc.RequestUpload(ctx, "u1", "f", c.mime, 100)
		if err != nil {
			t.Fatalf("%s: request: %v", c.name, err)
		}
		_, _ = svc.Confirm(ctx, "u1", slot.ID)
		_, _, err = svc.Load(ctx, "u1", slot.ID, 1<<20)
		if c.ok && err != nil {
			t.Fatalf("%s: refused: %v", c.name, err)
		}
		if !c.ok && !errors.Is(err, ErrUnsupported) {
			t.Fatalf("%s: expected ErrUnsupported, got %v", c.name, err)
		}
	}
}

func TestAdoptWithSoundMixesOnlyTheOwnersOriginal(t *testing.T) {
	ctx := context.Background()
	st := &memStore{items: map[string]Item{
		"orig-1": {ID: "orig-1", UserID: "u1", Kind: KindVideo, MIME: "video/mp4", Path: "u1/orig-1.mp4", Size: int64(len(testMP4)), Ready: true},
	}}
	svc := NewService(st, fakeStorage{}, fakeFetcher{data: testMP4})
	mixed := append(append([]byte{}, testMP4...), []byte("with sound")...)
	calls := 0
	mix := func(_ context.Context, video, source []byte) ([]byte, error) {
		calls++
		return mixed, nil
	}

	d, sound, err := svc.AdoptWithSound(ctx, "u1", "job-1", "https://cdn.example/v.mp4", "orig-1", "Suit", mix)
	if err != nil || !sound || d.Size != int64(len(mixed)) || calls != 1 {
		t.Fatalf("adopt: %+v sound=%v err=%v calls=%d", d, sound, err, calls)
	}
	// Once kept, the same job returns the same file without mixing again.
	if again, _, err := svc.AdoptWithSound(ctx, "u1", "job-1", "https://cdn.example/v.mp4", "orig-1", "Suit", mix); err != nil || again.ID != d.ID || calls != 1 {
		t.Fatalf("second adopt: %+v %v calls=%d", again, err, calls)
	}
	// Someone else's original is never read; the edit is kept silent instead.
	other, sound, err := svc.AdoptWithSound(ctx, "u2", "job-2", "https://cdn.example/v.mp4", "orig-1", "x", mix)
	if err != nil || sound || other.Size != int64(len(testMP4)) || calls != 1 {
		t.Fatalf("stranger: %+v sound=%v err=%v calls=%d", other, sound, err, calls)
	}
}

func TestAdoptWithSoundKeepsTheSilentEditWhenMixingFails(t *testing.T) {
	ctx := context.Background()
	st := &memStore{items: map[string]Item{
		"orig-1": {ID: "orig-1", UserID: "u1", Kind: KindVideo, MIME: "video/mp4", Path: "u1/orig-1.mp4", Size: int64(len(testMP4)), Ready: true},
	}}
	svc := NewService(st, fakeStorage{}, fakeFetcher{data: testMP4})
	broken := func(context.Context, []byte, []byte) ([]byte, error) { return nil, errors.New("ffmpeg died") }
	d, sound, err := svc.AdoptWithSound(ctx, "u1", "job-1", "https://cdn.example/v.mp4", "orig-1", "x", broken)
	if err != nil || sound || d.ID == "" {
		t.Fatalf("got %+v sound=%v err=%v, want the silent edit kept", d, sound, err)
	}
}

func TestAdoptPictureKeepsOnlyRealPicturesAsTheUsersOwn(t *testing.T) {
	jpeg := append([]byte{0xFF, 0xD8, 0xFF, 0xE0}, make([]byte, 64)...)
	st := &memStore{items: map[string]Item{}}
	svc := NewService(st, fakeStorage{}, fakeFetcher{data: jpeg})
	ctx := context.Background()

	kept, err := svc.AdoptPicture(ctx, "u1", "https://kie.example/hero.jpg", "Cast scene")
	if err != nil || kept.Kind != KindImage || kept.MIME != "image/jpeg" || kept.Name != "Cast scene" {
		t.Fatalf("adopt: %+v %v", kept, err)
	}
	if item := st.items[kept.ID]; item.UserID != "u1" || !item.Ready || !strings.HasPrefix(item.Path, "u1/") {
		t.Fatalf("the copy is filed as the user's own finished file: %+v", item)
	}
	page := NewService(&memStore{items: map[string]Item{}}, fakeStorage{}, fakeFetcher{data: []byte("<html><script>")})
	if _, err := page.AdoptPicture(ctx, "u1", "https://kie.example/x", "x"); !errors.Is(err, ErrUnsupported) {
		t.Fatalf("a page was kept as a picture: %v", err)
	}
}

type keptStorage struct {
	fakeStorage
	at map[string][]byte
}

func (k keptStorage) Upload(_ context.Context, _, path, _ string, data []byte) error {
	k.at[path] = data
	return nil
}

func TestANewVoiceTakesThePlaceOfTheClipAlreadySavedAndKeepsItsID(t *testing.T) {
	first := testMP4
	swapped := append(append([]byte{}, testMP4...), []byte("their-own-voice")...)
	st := &memStore{items: map[string]Item{}}
	kept := keptStorage{at: map[string][]byte{}}
	svc := NewService(st, kept, fakeFetcher{data: first})
	ctx := context.Background()

	saved, err := svc.AdoptVideo(ctx, "u1", "job-1", "https://cdn.example/v.mp4", "Part 1")
	if err != nil {
		t.Fatal(err)
	}
	after, err := svc.ReplaceVideo(ctx, "u1", "job-1", "Video clip", swapped)
	if err != nil || after.ID != saved.ID || len(st.items) != 1 {
		t.Fatalf("the clip keeps its id so the timeline still points at it: %+v %v (%d files)", after, err, len(st.items))
	}
	if got := kept.at[st.items[saved.ID].Path]; string(got) != string(swapped) || after.Size != int64(len(swapped)) {
		t.Fatalf("the saved file still has the first voice: %d bytes, size %d", len(got), after.Size)
	}

	early, err := svc.ReplaceVideo(ctx, "u1", "job-2", "Video clip", swapped)
	if err != nil {
		t.Fatal(err)
	}
	if later, err := svc.AdoptVideo(ctx, "u1", "job-2", "https://cdn.example/v.mp4", "Part 2"); err != nil || later.ID != early.ID {
		t.Fatalf("a clip copied after its swap must be the swapped one: %+v %v", later, err)
	}
	if string(kept.at[st.items[early.ID].Path]) != string(swapped) {
		t.Fatal("the later copy put the first voice back")
	}
	if _, err := svc.ReplaceVideo(ctx, "u1", "job-3", "x", []byte("<html>")); !errors.Is(err, ErrUnsupported) {
		t.Fatalf("only a real video replaces a clip: %v", err)
	}
}
