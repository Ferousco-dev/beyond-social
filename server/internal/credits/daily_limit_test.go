package credits

import (
	"context"
	"errors"
	"testing"
	"time"
)

type spentStore struct {
	*memStore
	spent, limit int
}

func (s spentStore) DailyUsage(context.Context, string, string, time.Time) (int, int, bool, error) {
	return s.spent, s.limit, true, nil
}

func TestNobodyIsStoppedByADailyLimitWhenItIsOff(t *testing.T) {
	m := newMem()
	m.balance["u1"] = 12000
	off := NewService(spentStore{memStore: m, spent: 5000, limit: 0})
	if err := off.Reserve(context.Background(), "u1", "job-1", 780, "video"); err != nil {
		t.Fatalf("a limit of 0 stopped someone with credits: %v", err)
	}
	on := NewService(spentStore{memStore: m, spent: 5000, limit: 1000})
	if err := on.Reserve(context.Background(), "u1", "job-2", 780, "video"); !errors.Is(err, ErrDailyLimit) {
		t.Fatalf("a limit that is set did not stop the spend: %v", err)
	}
}
