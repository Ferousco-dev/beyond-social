package credits

import (
	"context"
	"testing"
)

func TestTheLedgerCheckAlertsOnAMismatchAndClearsWhenBalancesAgree(t *testing.T) {
	var found []Mismatch
	reported, healthy := 0, 0
	check := &LedgerCheck{
		Find:    func(context.Context, int) ([]Mismatch, error) { return found, nil },
		Report:  func(_ context.Context, got []Mismatch) { reported += len(got) },
		Healthy: func(context.Context) { healthy++ },
	}
	check.Once(context.Background())
	if reported != 0 || healthy != 1 {
		t.Fatalf("all agree: reported %d healthy %d", reported, healthy)
	}
	found = []Mismatch{{UserID: "u1", Balance: 570, LedgerSum: 70}}
	check.Once(context.Background())
	if reported != 1 || healthy != 1 {
		t.Fatalf("a mismatch must be reported, not cleared: reported %d healthy %d", reported, healthy)
	}
}
