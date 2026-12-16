package discovery

import (
	"context"
	"encoding/json"
	"errors"
	"sync"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/apify"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

var jpegCover = append([]byte{0xFF, 0xD8, 0xFF, 0xE0}, make([]byte, 32)...)

type coverWeb map[string][]byte

func (w coverWeb) Fetch(_ context.Context, url string, _ int64) ([]byte, error) {
	if data, ok := w[url]; ok {
		return data, nil
	}
	return nil, errors.New("gone")
}

type coverShelf struct {
	mu    sync.Mutex
	saved map[string]string
}

func (s *coverShelf) Upload(_ context.Context, bucket, path, contentType string, _ []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.saved[bucket+"/"+path] = contentType
	return nil
}

func TestCoversAreKeptSoSavedSearchesNeverGoBlank(t *testing.T) {
	shelf := &coverShelf{saved: map[string]string{}}
	p := (&Processor{}).WithCovers(coverWeb{
		"https://p16.tiktokcdn.com/a.jpg": jpegCover,
		"https://cdn.instagram.com/b.jpg": jpegCover,
		"https://p16.tiktokcdn.com/html":  []byte("<html>"),
	}, shelf)
	videos := []video.Video{
		{Platform: video.TikTok, SourceID: "7301234567890123456", ThumbnailURL: "https://p16.tiktokcdn.com/a.jpg"},
		{Platform: video.Instagram, SourceID: "Cx_9-ab", ThumbnailURL: "https://cdn.instagram.com/b.jpg"},
		{Platform: video.TikTok, SourceID: "7301234567890000000", ThumbnailURL: "https://p16.tiktokcdn.com/expired.jpg"},
		{Platform: video.TikTok, SourceID: "7301234567890000001", ThumbnailURL: "https://p16.tiktokcdn.com/html"},
		{Platform: video.YouTube, SourceID: "dQw4w9WgXcQ", ThumbnailURL: "https://i.ytimg.com/vi/x/hq.jpg"},
		{Platform: video.TikTok, SourceID: "../../etc", ThumbnailURL: "https://p16.tiktokcdn.com/a.jpg"},
	}
	p.keepCovers(context.Background(), videos)

	want := []string{
		"/covers/tiktok/7301234567890123456",
		"/covers/instagram/Cx_9-ab",
		"https://p16.tiktokcdn.com/expired.jpg",
		"https://p16.tiktokcdn.com/html",
		"https://i.ytimg.com/vi/x/hq.jpg",
		"https://p16.tiktokcdn.com/a.jpg",
	}
	for i, v := range videos {
		if v.ThumbnailURL != want[i] {
			t.Errorf("video %d: %q, want %q", i, v.ThumbnailURL, want[i])
		}
	}
	if len(shelf.saved) != 2 || shelf.saved["user-media/covers/tiktok/7301234567890123456"] != "image/jpeg" {
		t.Fatalf("only real pictures with safe ids are stored: %v", shelf.saved)
	}
}

func TestACoverAddressIsBuiltOnlyFromAKnownPlatformAndSafeID(t *testing.T) {
	for _, bad := range [][2]string{{"youtube", "abc"}, {"tiktok", "../x"}, {"tiktok", ""}, {"tiktok", "a/b"}, {"x", "1"}} {
		if _, ok := CoverObject(bad[0], bad[1]); ok {
			t.Errorf("%v must be refused", bad)
		}
	}
	if path, ok := CoverObject("tiktok", "123"); !ok || path != "covers/tiktok/123" {
		t.Fatalf("got %q %v", path, ok)
	}
}

func TestAFinishedSearchSavesItsCoversBeforeItIsShown(t *testing.T) {
	repo, api := newMemRepo(), &fakeAPI{}
	proc, _ := newProc(repo, api)
	shelf := &coverShelf{saved: map[string]string{}}
	proc.WithCovers(coverWeb{"https://p16.tiktokcdn.com/c.jpg": jpegCover}, shelf)
	ctx := context.Background()
	d := queuedDiscovery(t, repo)
	proc.Handle(ctx, d)
	api.run = apify.Run{ID: "run1", Status: apify.StatusSucceeded, DefaultDatasetID: "ds1"}
	api.rows = []json.RawMessage{json.RawMessage(`{"id":"7301","text":"hi","webVideoUrl":"https://www.tiktok.com/@a/video/7301","videoMeta":{"duration":5,"coverUrl":"https://p16.tiktokcdn.com/c.jpg"}}`)}
	proc.Handle(ctx, repo.rows[d.ID])
	if got := repo.videos[d.ID]; len(got) != 1 || got[0].ThumbnailURL != "/covers/tiktok/7301" {
		t.Fatalf("the saved result points at our copy: %+v", got)
	}
}
