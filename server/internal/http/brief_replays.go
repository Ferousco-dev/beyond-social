package httpserver

import (
	"context"
	"sync"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/autofill"
)

// briefKept is how long a written brief can be asked for again.
const briefKept = 15 * time.Minute

// maxBriefKey bounds the key a browser may send.
const maxBriefKey = 64

// briefReplays gives a repeated ask for a brief the first ask's answer, so a
// page refreshed while its script is being written does not pay for a second.
// A brief that failed is forgotten, so trying again writes a new one.
type briefReplays struct {
	mu   sync.Mutex
	asks map[briefAsk]*briefWork
}

type briefAsk struct{ user, key string }

type briefWork struct {
	done    chan struct{}
	brief   autofill.Brief
	ok      bool
	expires time.Time
}

func newBriefReplays() *briefReplays { return &briefReplays{asks: map[briefAsk]*briefWork{}} }

// claim returns the work for this ask and whether the caller is the one to do it.
func (b *briefReplays) claim(user, key string) (*briefWork, bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	now := time.Now()
	for ask, work := range b.asks {
		if !work.expires.IsZero() && now.After(work.expires) {
			delete(b.asks, ask)
		}
	}
	ask := briefAsk{user, key}
	if work, found := b.asks[ask]; found {
		return work, false
	}
	work := &briefWork{done: make(chan struct{})}
	b.asks[ask] = work
	return work, true
}

// finish lets everyone waiting go. Work without a brief is forgotten.
func (b *briefReplays) finish(user, key string, work *briefWork) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if work.ok {
		work.expires = time.Now().Add(briefKept)
	} else {
		delete(b.asks, briefAsk{user, key})
	}
	close(work.done)
}

// wait returns the first ask's brief, or false when it failed or the caller left.
func (w *briefWork) wait(ctx context.Context) (autofill.Brief, bool) {
	select {
	case <-w.done:
		return w.brief, w.ok
	case <-ctx.Done():
		return autofill.Brief{}, false
	}
}
