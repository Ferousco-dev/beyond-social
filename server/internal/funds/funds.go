// Package funds makes sure the account that pays for video has enough left for
// the whole of a video before any of it is started, so a video is made in full
// or not begun.
package funds

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"sync"
	"time"
)

// ErrShort means the account cannot pay for the whole video. Nothing was started.
var ErrShort = errors.New("not enough left on the video account")

// ShortError carries the numbers, for an admin only.
type ShortError struct{ Left, Needed float64 }

func (e *ShortError) Error() string {
	return fmt.Sprintf("%s: %.0f left, %.0f needed", ErrShort, e.Left, e.Needed)
}

func (e *ShortError) Unwrap() error { return ErrShort }

const (
	// Spare covers what a clip costs beyond its seconds: the movement clip it
	// follows, and pictures drawn for it.
	Spare = 1.1
	// readWithin bounds the balance reading, so a slow provider never holds a start up.
	readWithin = 5 * time.Second
	// holdFor is how long a video that passed is counted before it shows in
	// the balance or in the saved videos.
	holdFor = time.Minute
)

// Need is what is still to be paid for: clip seconds, and seconds of a photo lip-synced to a voice.
type Need struct {
	ClipSeconds int
	TalkSeconds int
	Sound       bool
}

// Request is one start asking whether it can be paid for.
type Request struct {
	UserID string
	Need   Need
	// Keys are the idempotency keys of the clips and voices. A start whose key
	// already has a job was paid for before, so it is never refused.
	Keys []string
	// VideoID is the saved video asking, left out of what other videos still need.
	VideoID string
}

// Guard answers whether a video can be paid for in full.
type Guard struct {
	// Left reads what remains on the account.
	Left func(ctx context.Context) (float64, error)
	// Price is what a need costs, in the account's own unit.
	Price func(ctx context.Context, need Need) (float64, error)
	// Waiting is what other videos being made have yet to start.
	Waiting func(ctx context.Context, exceptVideoID string) ([]Need, error)
	// Started says whether any of the person's keys already has a job that did not fail.
	Started func(ctx context.Context, userID string, keys []string) (bool, error)
	// Short is told about a refusal, so an admin hears of it. Optional.
	Short func(ctx context.Context, err *ShortError)
	// Now is the clock; tests fix it.
	Now func() time.Time

	mu   sync.Mutex
	held map[string]hold
}

type hold struct {
	amount float64
	until  time.Time
}

func (g *Guard) now() time.Time {
	if g.Now != nil {
		return g.Now()
	}
	return time.Now()
}

// Check refuses with a ShortError when the account cannot pay for all of it.
// When a number cannot be read it lets the start through: a balance page that
// is down must not stop everyone's videos.
func (g *Guard) Check(ctx context.Context, r Request) error {
	if g == nil || r.Need.ClipSeconds+r.Need.TalkSeconds <= 0 {
		return nil
	}
	ctx, cancel := context.WithTimeout(ctx, readWithin)
	defer cancel()
	g.mu.Lock()
	defer g.mu.Unlock()

	started, err := g.Started(ctx, r.UserID, r.Keys)
	if err != nil {
		return unread("jobs", err)
	}
	if started {
		g.release(r.Keys)
		return nil
	}
	need, err := g.price(ctx, r.Need)
	if err != nil {
		return unread("price", err)
	}
	waiting, err := g.Waiting(ctx, r.VideoID)
	if err != nil {
		return unread("videos being made", err)
	}
	promised := g.promised(r.Keys)
	for _, other := range waiting {
		cost, err := g.price(ctx, other)
		if err != nil {
			return unread("price", err)
		}
		promised += cost
	}
	left, err := g.Left(ctx)
	if err != nil {
		return unread("balance", err)
	}
	if left-promised < need {
		short := &ShortError{Left: max(left-promised, 0), Needed: need}
		slog.Warn("video not started: the account is short", "left", left, "promised", promised, "needed", need)
		if g.Short != nil {
			g.Short(ctx, short)
		}
		return short
	}
	g.hold(r.Keys, need)
	return nil
}

func unread(what string, err error) error {
	slog.Warn("video account not checked", "unread", what, "error", err)
	return nil
}

func (g *Guard) price(ctx context.Context, need Need) (float64, error) {
	cost, err := g.Price(ctx, need)
	return cost * Spare, err
}

// promised is what videos let through moments ago will take, other than this one.
func (g *Guard) promised(own []string) float64 {
	now, total := g.now(), 0.0
	for key, h := range g.held {
		switch {
		case !h.until.After(now):
			delete(g.held, key)
		case !slices.Contains(own, key):
			total += h.amount
		}
	}
	return total
}

func (g *Guard) hold(keys []string, amount float64) {
	g.release(keys)
	if len(keys) == 0 {
		return
	}
	if g.held == nil {
		g.held = map[string]hold{}
	}
	g.held[keys[0]] = hold{amount: amount, until: g.now().Add(holdFor)}
}

func (g *Guard) release(keys []string) {
	for _, key := range keys {
		delete(g.held, key)
	}
}
