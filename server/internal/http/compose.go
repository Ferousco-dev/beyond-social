package httpserver

import (
	"sync"
	"time"
)

// scriptDraftsPerHour caps the free Live Avatar script drafts the same way.
const scriptDraftsPerHour = 30

// rewriteGate allows a set number of free model calls per user per hour.
type rewriteGate struct {
	limit int
	mu    sync.Mutex
	used  map[string][]time.Time
	now   func() time.Time
}

func newHourlyGate(limit int) *rewriteGate {
	return &rewriteGate{limit: limit, used: map[string][]time.Time{}, now: time.Now}
}

// allow spends one rewrite, or says how long until one is free.
func (g *rewriteGate) allow(userID string) (bool, time.Duration) {
	g.mu.Lock()
	defer g.mu.Unlock()
	now := g.now()
	if len(g.used) > 10_000 {
		for k, times := range g.used {
			if len(within(times, now, time.Hour)) == 0 {
				delete(g.used, k)
			}
		}
	}
	times := within(g.used[userID], now, time.Hour)
	if len(times) >= g.limit {
		g.used[userID] = times
		return false, time.Hour - now.Sub(times[0])
	}
	g.used[userID] = append(times, now)
	return true, 0
}
