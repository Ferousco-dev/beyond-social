package media

import (
	"context"
	"log/slog"
	"sync"
	"time"
)

// Link is a short-lived address for one file, with when it stops working.
type Link struct {
	URL       string    `json:"url"`
	ExpiresAt time.Time `json:"expires_at"`
}

// MaxLinks bounds one batch.
const MaxLinks = 100

// reuseWhile is how much life a link must have left to be handed out again. A
// new address for the same picture makes the browser download it again, so one
// link is shared by every page opened in the ten minutes after it was signed.
// The browser counts on a link living this long (asset-library/freshness.ts).
const reuseWhile = viewTTL - 10*time.Minute

// maxKeptLinks bounds the links remembered at once.
const maxKeptLinks = 20_000

// keptLinks remembers signed links by storage path. Who may see a file is
// decided before this is asked, on every request.
type keptLinks struct {
	mu    sync.Mutex
	links map[string]Link
}

func (k *keptLinks) get(path string, now time.Time) (Link, bool) {
	k.mu.Lock()
	defer k.mu.Unlock()
	link, ok := k.links[path]
	return link, ok && link.ExpiresAt.Sub(now) >= reuseWhile
}

func (k *keptLinks) put(path string, link Link, now time.Time) {
	k.mu.Lock()
	defer k.mu.Unlock()
	if len(k.links) >= maxKeptLinks {
		for p, l := range k.links {
			if l.ExpiresAt.Sub(now) < reuseWhile {
				delete(k.links, p)
			}
		}
	}
	if k.links == nil || len(k.links) >= maxKeptLinks {
		k.links = map[string]Link{}
	}
	k.links[path] = link
}

// ViewURL is a short-lived link for showing the user their own file.
func (s *Service) ViewURL(ctx context.Context, userID, id string) (string, error) {
	item, err := s.store.Get(ctx, userID, id)
	if err != nil {
		return "", err
	}
	if !item.Ready {
		return "", ErrNotUploaded
	}
	now := time.Now()
	if link, ok := s.kept.get(item.Path, now); ok {
		return link.URL, nil
	}
	url, err := s.storage.SignedURL(ctx, Bucket, item.Path, viewTTL)
	if err == nil {
		s.kept.put(item.Path, Link{URL: url, ExpiresAt: now.Add(viewTTL)}, now)
	}
	return url, err
}

// ViewLinks returns links for the user's own finished files: one read of the
// database and at most one call to storage, however many files there are.
// A file that is not theirs, not finished or cannot be signed is left out, the
// same answer a single request would give, so a caller can ask for a whole
// timeline's files in one go.
func (s *Service) ViewLinks(ctx context.Context, userID string, ids []string) map[string]Link {
	if len(ids) > MaxLinks {
		ids = ids[:MaxLinks]
	}
	links := make(map[string]Link, len(ids))
	if len(ids) == 0 {
		return links
	}
	items, err := s.store.GetMany(ctx, userID, ids)
	if err != nil {
		slog.Error("read files to link", "error", err)
		return links
	}
	now := time.Now()
	var paths []string
	for _, item := range items {
		if !item.Ready {
			continue
		}
		if link, ok := s.kept.get(item.Path, now); ok {
			links[item.ID] = link
			continue
		}
		paths = append(paths, item.Path)
	}
	if len(paths) == 0 {
		return links
	}
	signed, err := s.storage.SignedURLs(ctx, Bucket, paths, viewTTL)
	if err != nil {
		slog.Error("sign file links", "error", err, "files", len(paths))
		return links
	}
	for _, item := range items {
		if url := signed[item.Path]; url != "" && item.Ready {
			link := Link{URL: url, ExpiresAt: now.Add(viewTTL)}
			s.kept.put(item.Path, link, now)
			links[item.ID] = link
		}
	}
	return links
}
