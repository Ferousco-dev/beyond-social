package discovery

import (
	"bytes"
	"context"
	"log/slog"
	"regexp"
	"sync"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

// Cover pictures from TikTok and Instagram are signed links that stop working
// within hours or days, so a saved search soon shows blank tiles. Each one is
// copied to our own storage while it still works and served from a lasting
// address on our site instead.
const (
	CoverBucket   = "user-media"
	coverFolder   = "covers/"
	maxCoverBytes = 2 << 20
	coversAtOnce  = 6
	coversTimeout = 25 * time.Second
)

var coverID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

// CoverFetcher downloads a picture from the open internet, refusing private addresses.
type CoverFetcher interface {
	Fetch(ctx context.Context, rawURL string, maxBytes int64) ([]byte, error)
}

// CoverStore keeps a copy of a picture.
type CoverStore interface {
	Upload(ctx context.Context, bucket, path, contentType string, data []byte) error
}

// CoverObject is where a post's cover is kept, or false when the platform or
// id is not one of ours (which also keeps the path safe to build).
func CoverObject(platform, id string) (string, bool) {
	if (platform != string(video.TikTok) && platform != string(video.Instagram)) || !coverID.MatchString(id) {
		return "", false
	}
	return coverFolder + platform + "/" + id, true
}

// WithCovers turns on keeping copies of cover pictures.
func (p *Processor) WithCovers(fetcher CoverFetcher, store CoverStore) *Processor {
	p.coverFetcher, p.coverStore = fetcher, store
	return p
}

// keepCovers copies what covers it can and points those posts at the copy. A
// cover that cannot be copied keeps its original link: a search never fails
// over a picture.
func (p *Processor) keepCovers(ctx context.Context, videos []video.Video) {
	if p.coverFetcher == nil || p.coverStore == nil {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, coversTimeout)
	defer cancel()
	slots := make(chan struct{}, coversAtOnce)
	var wg sync.WaitGroup
	for i := range videos {
		v := &videos[i]
		object, ok := CoverObject(string(v.Platform), v.SourceID)
		if !ok || v.ThumbnailURL == "" {
			continue
		}
		wg.Add(1)
		slots <- struct{}{}
		go func() {
			defer wg.Done()
			defer func() { <-slots }()
			if link, ok := p.keepCover(ctx, v.ThumbnailURL, object); ok {
				v.ThumbnailURL = link
			}
		}()
	}
	wg.Wait()
}

func (p *Processor) keepCover(ctx context.Context, source, object string) (string, bool) {
	data, err := p.coverFetcher.Fetch(ctx, source, maxCoverBytes)
	if err != nil {
		slog.Warn("cover not copied", "error", err)
		return "", false
	}
	mime := pictureType(data)
	if mime == "" {
		return "", false
	}
	if err := p.coverStore.Upload(ctx, CoverBucket, object, mime, data); err != nil {
		slog.Warn("cover not stored", "error", err)
		return "", false
	}
	return "/" + object, true
}

// pictureType names a JPEG, PNG or WebP by its first bytes, or "" for anything else.
func pictureType(data []byte) string {
	switch {
	case bytes.HasPrefix(data, []byte{0xFF, 0xD8, 0xFF}):
		return "image/jpeg"
	case bytes.HasPrefix(data, []byte("\x89PNG\r\n\x1a\n")):
		return "image/png"
	case len(data) > 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WEBP":
		return "image/webp"
	}
	return ""
}
