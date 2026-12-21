// Package purge erases what a deleted account made: its files and every row of its content. Payments, invoices, subscriptions, the
// credit ledger and the admin audit log are kept, because they are financial
// and legal records, and the profile stays as an anonymous stub they point to.
package purge

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"
)

// Paths are the stored files that belong to one person.
type Paths struct {
	// Media are objects in the media bucket, Footage in the avatar recording bucket.
	Media   []string
	Footage []string
}

type Store interface {
	// Pending lists deleted accounts whose content has not been erased yet.
	Pending(ctx context.Context, limit int) ([]string, error)
	Paths(ctx context.Context, userID string) (Paths, error)
	// Erase removes every row of content and anonymises the profile, in one step.
	Erase(ctx context.Context, userID string) error
}

// LogRetention is how long operational logs are kept while an account stays
// open: token counts, usage events and provider spend. Thirteen months covers
// a yearly plan and its renewal; older rows serve no purpose and are deleted.
const LogRetention = 395 * 24 * time.Hour

// pruneEvery spaces out the log clean-up; it needs no more than a daily pass.
const pruneEvery = 24 * time.Hour

// Pruner deletes operational logs older than a cut-off. A store that cannot
// prune simply keeps them.
type Pruner interface {
	PruneLogs(ctx context.Context, before time.Time) (int64, error)
}

// CopyRetention is how long a copy of someone else's post is kept. People
// fetch one to watch it and choose a part; after a day it is deleted, and the
// page that shows the video says so.
const CopyRetention = 24 * time.Hour

// copiesPerPass bounds one clean-up pass; the next pass takes the rest.
const copiesPerPass = 200

// Copy is one stored copy of a linked video.
type Copy struct{ ID, Path string }

// Copies finds and forgets stored copies of linked videos. A store without it
// keeps them.
type Copies interface {
	ExpiredCopies(ctx context.Context, before time.Time, limit int) ([]Copy, error)
	RemoveCopy(ctx context.Context, id string) error
}

type Files interface {
	Delete(ctx context.Context, bucket, path string) error
}

type Purger struct {
	store         Store
	files         Files
	mediaBucket   string
	footageBucket string
	lastPrune     time.Time
}

func New(store Store, files Files, mediaBucket, footageBucket string) *Purger {
	return &Purger{store: store, files: files, mediaBucket: mediaBucket, footageBucket: footageBucket}
}

// Purge erases one account's content: its stored files first, then its rows.
// Repeating it is safe.
func (p *Purger) Purge(ctx context.Context, userID string) error {
	paths, err := p.store.Paths(ctx, userID)
	if err != nil {
		return err
	}
	var failed []error
	for _, path := range paths.Media {
		if err := p.files.Delete(ctx, p.mediaBucket, path); err != nil {
			failed = append(failed, err)
		}
	}
	for _, path := range paths.Footage {
		if err := p.files.Delete(ctx, p.footageBucket, path); err != nil {
			failed = append(failed, err)
		}
	}
	// A file that could not be removed keeps its row, so the next run finds it again.
	if err := errors.Join(failed...); err != nil {
		return fmt.Errorf("purge: files: %w", err)
	}
	return p.store.Erase(ctx, userID)
}

// Run erases deleted accounts that were missed, on a schedule, until ctx ends.
func (p *Purger) Run(ctx context.Context, every time.Duration) {
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		p.once(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (p *Purger) once(ctx context.Context) {
	p.prune(ctx, time.Now())
	p.expireCopies(ctx, time.Now())
	ids, err := p.store.Pending(ctx, 20)
	if err != nil {
		slog.Error("list accounts to purge", "error", err)
		return
	}
	for _, id := range ids {
		if err := p.Purge(ctx, id); err != nil {
			slog.Error("purge account", "user", id, "error", err)
		}
	}
}

// prune deletes old operational logs at most once a day.
func (p *Purger) prune(ctx context.Context, now time.Time) {
	pruner, ok := p.store.(Pruner)
	if !ok || now.Sub(p.lastPrune) < pruneEvery {
		return
	}
	p.lastPrune = now
	n, err := pruner.PruneLogs(ctx, now.Add(-LogRetention))
	if err != nil {
		slog.Error("prune old logs", "error", err)
		return
	}
	if n > 0 {
		slog.Info("pruned old logs", "rows", n)
	}
}

// expireCopies deletes copies of linked videos older than CopyRetention: the
// file first, then its row, so a file that could not be deleted is tried again
// on the next pass instead of being forgotten.
func (p *Purger) expireCopies(ctx context.Context, now time.Time) int {
	copies, ok := p.store.(Copies)
	if !ok {
		return 0
	}
	expired, err := copies.ExpiredCopies(ctx, now.Add(-CopyRetention), copiesPerPass)
	if err != nil {
		slog.Error("list expired video copies", "error", err)
		return 0
	}
	removed := 0
	for _, c := range expired {
		if err := p.files.Delete(ctx, p.mediaBucket, c.Path); err != nil {
			slog.Error("delete expired video copy", "media", c.ID, "error", err)
			continue
		}
		if err := copies.RemoveCopy(ctx, c.ID); err != nil {
			slog.Error("forget expired video copy", "media", c.ID, "error", err)
			continue
		}
		removed++
	}
	if removed > 0 {
		slog.Info("deleted expired video copies", "count", removed)
	}
	return removed
}
