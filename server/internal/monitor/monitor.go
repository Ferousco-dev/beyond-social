// Package monitor says what is failing and what is being made right now, for
// the owner's own assistant. It names no member and shows nothing they wrote.
package monitor

import (
	"context"
	"time"
)

const (
	// DefaultWindow and MaxWindow bound how far back a question looks.
	DefaultWindow = 24 * time.Hour
	MaxWindow     = 7 * 24 * time.Hour
	// MaxRows is the most one answer holds.
	MaxRows = 50
	// StuckAfter is how long work may run before it is reported as stuck. A clip takes about six minutes.
	StuckAfter = 45 * time.Minute
)

// Failure is one thing that went wrong. State is "failed", "stuck", "paused" or "open".
type Failure struct {
	ID     string    `json:"id"`
	What   string    `json:"what"`
	State  string    `json:"state"`
	Reason string    `json:"reason"`
	Count  int       `json:"count"`
	At     time.Time `json:"at"`
}

// Making is one video or job still running.
type Making struct {
	ID        string    `json:"id"`
	What      string    `json:"what"`
	State     string    `json:"state"`
	PartsDone int       `json:"parts_done"`
	Parts     int       `json:"parts"`
	StartedAt time.Time `json:"started_at"`
}

type Store interface {
	// Failures lists what failed or got stuck since then, newest first.
	Failures(ctx context.Context, since time.Time, limit int) ([]Failure, error)
	// InProgress lists what is still being made, oldest first.
	InProgress(ctx context.Context, limit int) ([]Making, error)
}

// Window turns a number of minutes into a bounded look back.
func Window(minutes int) time.Duration {
	if minutes <= 0 {
		return DefaultWindow
	}
	if minutes >= int(MaxWindow/time.Minute) {
		return MaxWindow
	}
	return time.Duration(minutes) * time.Minute
}
