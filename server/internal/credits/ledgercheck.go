package credits

import (
	"context"
	"log/slog"
	"time"
)

// Mismatch is a member whose balance is not the sum of their ledger rows. The
// balance is a running total kept beside the ledger for speed; the ledger is
// the record. A mismatch means something wrote one without the other.
type Mismatch struct {
	UserID    string
	Balance   int
	LedgerSum int
}

// LedgerCheck compares every balance with its ledger once a day and tells an
// admin when any differ, so a wrong balance is caught before a member sees it.
type LedgerCheck struct {
	Find func(ctx context.Context, limit int) ([]Mismatch, error)
	// Report raises the alert for what was found. It is not called when all is well.
	Report func(ctx context.Context, found []Mismatch)
	// Healthy closes the alert once the balances agree again. Optional.
	Healthy  func(ctx context.Context)
	Interval time.Duration
}

// MismatchSample is how many mismatches one check reads, enough to show the size
// of a problem without loading every account.
const MismatchSample = 50

func (c *LedgerCheck) Run(ctx context.Context) {
	interval := c.Interval
	if interval <= 0 {
		interval = 24 * time.Hour
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		c.Once(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// Once runs one check and returns what it found.
func (c *LedgerCheck) Once(ctx context.Context) []Mismatch {
	found, err := c.Find(ctx, MismatchSample)
	if err != nil {
		slog.Warn("ledger check failed", "error", err)
		return nil
	}
	if len(found) == 0 {
		slog.Info("ledger check", "mismatches", 0)
		if c.Healthy != nil {
			c.Healthy(ctx)
		}
		return nil
	}
	slog.Error("ledger check", "mismatches", len(found))
	if c.Report != nil {
		c.Report(ctx, found)
	}
	return found
}
