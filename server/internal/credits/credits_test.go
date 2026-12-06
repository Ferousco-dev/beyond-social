package credits

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

// memStore is a single-lock in-memory Store, enough to exercise the service
// rules. The SQL implementation is covered by the database tests.
type memStore struct {
	mu       sync.Mutex
	balance  map[string]int
	keys     map[string]Entry
	prices   map[string]Price
	settings map[string]int
	signups  map[string]string
}

func newMem() *memStore {
	return &memStore{balance: map[string]int{}, keys: map[string]Entry{}, prices: map[string]Price{
		"video_transform:5:720p": {Credits: 18, Enabled: true},
		ActionTalkingSecond:      {Credits: 4, Enabled: true},
	}}
}

func (m *memStore) Apply(_ context.Context, e Entry) (int, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, dup := m.keys[e.Key]; dup {
		return m.balance[e.UserID], false, nil
	}
	if m.balance[e.UserID]+e.Amount < 0 {
		return m.balance[e.UserID], false, ErrInsufficient
	}
	m.balance[e.UserID] += e.Amount
	m.keys[e.Key] = e
	return m.balance[e.UserID], true, nil
}
func (m *memStore) EntryAmount(_ context.Context, key string) (int, bool, error) {
	e, ok := m.keys[key]
	return e.Amount, ok, nil
}
func (m *memStore) Balance(_ context.Context, u string) (int, error) { return m.balance[u], nil }
func (m *memStore) Reserved(_ context.Context, jobID string) (int, error) {
	return -m.keys["reserve:"+jobID].Amount, nil
}
func (m *memStore) DailyUsage(context.Context, string, string, time.Time) (int, int, bool, error) {
	return 0, 0, false, nil
}
func (m *memStore) SpentSince(context.Context, string, time.Time) (int, error) { return 0, nil }
func (m *memStore) SignupOwner(_ context.Context, key, userID string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.signups == nil {
		m.signups = map[string]string{}
	}
	if _, taken := m.signups[key]; !taken {
		m.signups[key] = userID
	}
	return m.signups[key], nil
}
func (m *memStore) Setting(_ context.Context, key string) (int, bool, error) {
	v, ok := m.settings[key]
	return v, ok, nil
}
func (m *memStore) Price(_ context.Context, a string) (Price, bool, error) {
	p, ok := m.prices[a]
	return p, ok, nil
}

func transformJob(id string) jobs.Job {
	return jobs.Job{ID: id, UserID: "u1", Type: "video_transform", Input: map[string]any{"duration": "5", "resolution": "720p"}}
}

func TestReserveRefusesWhenShortAndChargesNothing(t *testing.T) {
	m := newMem()
	m.balance["u1"] = 10
	b := NewJobBiller(NewService(m))
	if err := b.Reserve(context.Background(), transformJob("j1")); !errors.Is(err, ErrInsufficient) {
		t.Fatalf("err = %v", err)
	}
	if m.balance["u1"] != 10 {
		t.Fatalf("balance = %d", m.balance["u1"])
	}
}

func TestFailedJobIsRefundedOnceEvenIfFinishedTwice(t *testing.T) {
	m := newMem()
	m.balance["u1"] = 30
	b := NewJobBiller(NewService(m))
	ctx := context.Background()
	job := transformJob("j1")
	if err := b.Reserve(ctx, job); err != nil || m.balance["u1"] != 12 {
		t.Fatalf("reserve: %v balance=%d", err, m.balance["u1"])
	}
	job.Status = jobs.StatusFailed
	for range 2 {
		if err := b.Finish(ctx, job); err != nil {
			t.Fatal(err)
		}
	}
	if m.balance["u1"] != 30 {
		t.Fatalf("balance = %d, want 30", m.balance["u1"])
	}
}

func TestSettleAfterRefundDoesNotChargeOrRefundAgain(t *testing.T) {
	m := newMem()
	m.balance["u1"] = 30
	b := NewJobBiller(NewService(m))
	ctx := context.Background()
	job := transformJob("j1")
	_ = b.Reserve(ctx, job)
	job.Status = jobs.StatusFailed
	_ = b.Finish(ctx, job)
	job.Status = jobs.StatusCompleted
	_ = b.Finish(ctx, job)
	if m.balance["u1"] != 30 {
		t.Fatalf("balance = %d, want 30", m.balance["u1"])
	}
}

func TestLipSyncIsChargedForEachSecondOfTheRecording(t *testing.T) {
	m := newMem()
	m.balance["u1"] = 100
	b := NewJobBiller(NewService(m))
	ctx := context.Background()
	// A 9.7 second recording is stored as 10 seconds when the job is submitted.
	job := jobs.Job{ID: "j2", UserID: "u1", Type: "live_avatar", Input: map[string]any{"seconds": float64(10)}}
	if err := b.Reserve(ctx, job); err != nil || m.balance["u1"] != 60 {
		t.Fatalf("reserve: %v balance=%d, want 60", err, m.balance["u1"])
	}
	job.Status = jobs.StatusCompleted
	if err := b.Finish(ctx, job); err != nil || m.balance["u1"] != 60 {
		t.Fatalf("finish keeps the reservation: %v balance=%d", err, m.balance["u1"])
	}
	failed := jobs.Job{ID: "j3", UserID: "u1", Type: "live_avatar", Input: map[string]any{"seconds": float64(5)}}
	if err := b.Reserve(ctx, failed); err != nil {
		t.Fatal(err)
	}
	failed.Status = jobs.StatusFailed
	if err := b.Finish(ctx, failed); err != nil || m.balance["u1"] != 60 {
		t.Fatalf("a failed lip-sync is refunded: %v balance=%d", err, m.balance["u1"])
	}
}

func TestConcurrentReservesCannotOverspend(t *testing.T) {
	m := newMem()
	m.balance["u1"] = 36
	b := NewJobBiller(NewService(m))
	var wg sync.WaitGroup
	var ok, short int
	var mu sync.Mutex
	for i := range 10 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			err := b.Reserve(context.Background(), transformJob(string(rune('a'+i))))
			mu.Lock()
			defer mu.Unlock()
			if err == nil {
				ok++
			} else if errors.Is(err, ErrInsufficient) {
				short++
			}
		}()
	}
	wg.Wait()
	if ok != 2 || short != 8 || m.balance["u1"] != 0 {
		t.Fatalf("ok=%d short=%d balance=%d", ok, short, m.balance["u1"])
	}
}

func TestDisabledOrUnpricedActionIsUnavailable(t *testing.T) {
	m := newMem()
	m.prices["video_transform:5:720p"] = Price{Credits: 18, Enabled: false}
	b := NewJobBiller(NewService(m))
	if err := b.Reserve(context.Background(), transformJob("j1")); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("err = %v", err)
	}
}

func TestAdjustNeedsAReason(t *testing.T) {
	s := NewService(newMem())
	if _, err := s.Adjust(context.Background(), "u1", 5, "k", "", "admin"); err == nil {
		t.Fatal("adjustment without a reason accepted")
	}
}

func TestAnalysisIsAFlatPriceAndRefundedOnFailure(t *testing.T) {
	m := newMem()
	m.prices["video_analysis"] = Price{Credits: 2, Enabled: true}
	m.balance["u1"] = 5
	b := NewJobBiller(NewService(m))
	ctx := context.Background()
	job := jobs.Job{ID: "a1", UserID: "u1", Type: "video_analysis"}
	if err := b.Reserve(ctx, job); err != nil || m.balance["u1"] != 3 {
		t.Fatalf("reserve: %v balance=%d", err, m.balance["u1"])
	}
	job.Status = jobs.StatusFailed
	if err := b.Finish(ctx, job); err != nil || m.balance["u1"] != 5 {
		t.Fatalf("refund: %v balance=%d", err, m.balance["u1"])
	}
}

func TestGeneratedVideoIsChargedPerSecondAndRefundedOnFailure(t *testing.T) {
	m := newMem()
	m.prices["video_generate_second"] = Price{Credits: 4, Enabled: true}
	m.balance["u1"] = 100
	b := NewJobBiller(NewService(m))
	ctx := context.Background()
	job := jobs.Job{ID: "g1", UserID: "u1", Type: "video_generate", Input: map[string]any{
		"scenes": []any{
			map[string]any{"prompt": "a", "seconds": float64(5)},
			map[string]any{"prompt": "b", "seconds": float64(6)},
		},
	}}
	if err := b.Reserve(ctx, job); err != nil || m.balance["u1"] != 100-44 {
		t.Fatalf("reserve: %v balance=%d, want 56", err, m.balance["u1"])
	}
	job.Status = jobs.StatusFailed
	if err := b.Finish(ctx, job); err != nil || m.balance["u1"] != 100 {
		t.Fatalf("refund: %v balance=%d", err, m.balance["u1"])
	}
}

func TestAVideoThatFailedItsQualityCheckTwiceIsRefunded(t *testing.T) {
	m := newMem()
	m.prices["video_generate_second"] = Price{Credits: 4, Enabled: true}
	m.balance["u1"] = 100
	b := NewJobBiller(NewService(m))
	ctx := context.Background()
	job := jobs.Job{ID: "g2", UserID: "u1", Type: "video_generate", Input: map[string]any{
		"scenes": []any{map[string]any{"prompt": "a", "seconds": float64(5)}},
	}}
	if err := b.Reserve(ctx, job); err != nil || m.balance["u1"] != 80 {
		t.Fatalf("reserve: %v balance=%d, want 80", err, m.balance["u1"])
	}
	job.Status = jobs.StatusCompleted
	job.Result = map[string]any{jobs.ResultQuality: jobs.Quality{Remade: true, Problems: []string{"melted text"}, Refunded: true}.Map()}
	if err := b.Finish(ctx, job); err != nil || m.balance["u1"] != 100 {
		t.Fatalf("a delivered but broken video gives the credits back: %v balance=%d", err, m.balance["u1"])
	}
}

func TestPurchaseAddsOnceAndClawbackNeverGoesBelowZero(t *testing.T) {
	svc, ctx := NewService(newMem()), context.Background()
	if applied, err := svc.Purchase(ctx, "u1", 200, "purchase:p1", "bought Starter"); err != nil || !applied {
		t.Fatalf("purchase: %v %v", applied, err)
	}
	if applied, _ := svc.Purchase(ctx, "u1", 200, "purchase:p1", "bought Starter"); applied {
		t.Fatal("a repeated payment message added credits twice")
	}
	if bal, _ := svc.Balance(ctx, "u1"); bal != 200 {
		t.Fatalf("balance = %d", bal)
	}
	if _, err := svc.Purchase(ctx, "u1", 0, "purchase:zero", "x"); err == nil {
		t.Fatal("an empty purchase was accepted")
	}
	if took, err := svc.Clawback(ctx, "u1", 500, "refund:p1", "refunded"); err != nil || took != 200 {
		t.Fatalf("clawback took %d (%v), want what was left", took, err)
	}
	// A repeat takes nothing more; it reports what the first one took so a caller can record it.
	if took, _ := svc.Clawback(ctx, "u1", 500, "refund:p1", "refunded"); took != 200 {
		t.Fatalf("a repeated clawback reported %d", took)
	}
	if bal, _ := svc.Balance(ctx, "u1"); bal != 0 {
		t.Fatalf("balance = %d", bal)
	}
}

func TestARepeatedClawbackReportsWhatItTookTheFirstTime(t *testing.T) {
	store := newMem()
	svc := NewService(store)
	ctx := context.Background()
	store.balance["u1"] = 30
	first, err := svc.Clawback(ctx, "u1", 20, "refund:p1:100", "refund")
	if err != nil || first != 20 {
		t.Fatalf("first = %d %v", first, err)
	}
	again, err := svc.Clawback(ctx, "u1", 20, "refund:p1:100", "refund")
	if err != nil || again != 20 || store.balance["u1"] != 10 {
		t.Fatalf("repeat = %d %v balance %d", again, err, store.balance["u1"])
	}
}
