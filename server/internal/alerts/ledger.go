package alerts

import (
	"context"
	"fmt"
	"log/slog"
	"time"
)

// KindLedgerMismatch is raised when a member's balance is not the sum of their
// credit ledger. Only we can put it right, with a correcting ledger row.
const (
	KindLedgerMismatch = "ledger_mismatch"
	LedgerProvider     = "credits"
)

// LedgerMismatch records that count balances differ from their ledger, naming
// the first member so an admin can open them. Best effort, like Report.
func (s *Service) LedgerMismatch(ctx context.Context, count int, firstUser string) {
	if s == nil || count <= 0 {
		return
	}
	noun := "balance differs"
	if count > 1 {
		noun = "balances differ"
	}
	alert := Alert{
		Kind: KindLedgerMismatch, Provider: LedgerProvider, UserID: firstUser,
		Message: fmt.Sprintf("%d member %s from their credit history. First: user %s", count, noun, firstUser),
	}
	saveCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	saved, notify, err := s.store.Record(saveCtx, alert)
	slog.Error("admin alert", "kind", alert.Kind, "count", count, "error", err)
	if err == nil && notify && s.sender != nil {
		if err := s.sender.Send(saveCtx, saved); err != nil {
			slog.Warn("alert delivery failed", "error", err)
		}
	}
}
