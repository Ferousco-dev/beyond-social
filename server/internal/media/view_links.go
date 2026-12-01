package media

import (
	"context"
	"sync"
	"time"
)

// ViewURL is a short-lived link for showing the user their own file.
func (s *Service) ViewURL(ctx context.Context, userID, id string) (string, error) {
	item, err := s.store.Get(ctx, userID, id)
	if err != nil {
		return "", err
	}
	if !item.Ready {
		return "", ErrNotUploaded
	}
	return s.storage.SignedURL(ctx, Bucket, item.Path, viewTTL)
}

// Link is a short-lived address for one file, with when it stops working.
type Link struct {
	URL       string    `json:"url"`
	ExpiresAt time.Time `json:"expires_at"`
}

// maxLinks bounds one batch, and linkWorkers how many are signed at once.
const (
	MaxLinks    = 100
	linkWorkers = 8
)

// ViewLinks returns links for the user's own finished files, signed together.
// A file that is not theirs, not finished or cannot be signed is left out, the
// same answer a single request would give, so a caller can ask for a whole
// timeline's files in one go.
func (s *Service) ViewLinks(ctx context.Context, userID string, ids []string) map[string]Link {
	if len(ids) > MaxLinks {
		ids = ids[:MaxLinks]
	}
	var (
		mu    sync.Mutex
		wg    sync.WaitGroup
		links = make(map[string]Link, len(ids))
		slots = make(chan struct{}, linkWorkers)
	)
	for _, id := range ids {
		wg.Add(1)
		slots <- struct{}{}
		go func() {
			defer func() { <-slots; wg.Done() }()
			expires := time.Now().Add(viewTTL)
			url, err := s.ViewURL(ctx, userID, id)
			if err != nil {
				return
			}
			mu.Lock()
			links[id] = Link{URL: url, ExpiresAt: expires}
			mu.Unlock()
		}()
	}
	wg.Wait()
	return links
}
