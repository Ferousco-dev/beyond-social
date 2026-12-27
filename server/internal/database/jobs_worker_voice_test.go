package database

import (
	"testing"
	"time"
)

func TestASwapLostToARestartStopsSayingItIsCloning(t *testing.T) {
	now := time.Date(2026, 12, 27, 14, 0, 0, 0, time.UTC)
	began := func(ago time.Duration) string { return now.Add(-ago).Format(time.RFC3339) }
	for name, tc := range map[string]struct{ state, at, want string }{
		"just began":      {"cloning", began(30 * time.Second), "cloning"},
		"lost":            {"cloning", began(11 * time.Minute), ""},
		"no start time":   {"cloning", "", ""},
		"done stays done": {"done", began(48 * time.Hour), "done"},
	} {
		if got := LiveVoiceState(tc.state, tc.at, now); got != tc.want {
			t.Fatalf("%s: got %q, want %q", name, got, tc.want)
		}
	}
}
