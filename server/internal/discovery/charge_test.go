package discovery

import (
	"context"
	"encoding/json"
	"sync"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/apify"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

type fakeBiller struct {
	mu       sync.Mutex
	reserved map[string]bool
	closed   map[string]bool // id -> delivered
}

func newFakeBiller() *fakeBiller {
	return &fakeBiller{reserved: map[string]bool{}, closed: map[string]bool{}}
}

func (b *fakeBiller) Reserve(ctx context.Context, _, id string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.reserved[id] = true
	return nil
}

func (b *fakeBiller) Close(ctx context.Context, _, id string, delivered bool) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if _, done := b.closed[id]; !done {
		b.closed[id] = delivered
	}
	return nil
}

func (b *fakeBiller) state(id string) (closed, delivered bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	delivered, closed = b.closed[id]
	return closed, delivered
}

func finishedSearch(t *testing.T, rows ...json.RawMessage) (*Service, *fakeBiller, Discovery) {
	t.Helper()
	repo, biller := newMemRepo(), newFakeBiller()
	svc := NewService(repo, nil).WithBiller(biller)
	d, err := svc.Create(context.Background(), alice, Params{Platform: video.TikTok, Query: "cats", Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	api := &fakeAPI{run: apify.Run{ID: "run1", Status: apify.StatusSucceeded, DefaultDatasetID: "ds1"}, rows: rows}
	proc, _ := newProc(repo, api)
	proc.WithBiller(biller)
	d.ApifyRunID = "run1"
	proc.Handle(context.Background(), d)
	if got := repo.rows[d.ID].Status; got != StatusCompleted {
		t.Fatalf("status = %s, want completed", got)
	}
	return svc, biller, repo.rows[d.ID]
}

func TestASearchIsPaidForOnlyWhenItsOwnerReadsTheResults(t *testing.T) {
	svc, biller, d := finishedSearch(t, json.RawMessage(tiktokRow))
	if closed, _ := biller.state(d.ID); closed {
		t.Fatal("a finished search nobody has read must not be charged yet: the person may have left the page")
	}
	if _, _, err := svc.Videos(context.Background(), bob, d.ID, 10, 0); err == nil {
		t.Fatal("someone else's read must be refused")
	}
	if closed, _ := biller.state(d.ID); closed {
		t.Fatal("someone else's read must not settle the owner's charge")
	}
	if _, _, err := svc.Videos(context.Background(), alice, d.ID, 10, 0); err != nil {
		t.Fatal(err)
	}
	if closed, delivered := biller.state(d.ID); !closed || !delivered {
		t.Fatalf("after the owner reads the results the charge must be kept: closed=%v delivered=%v", closed, delivered)
	}
}

func TestASearchThatFindsNothingIsRefunded(t *testing.T) {
	_, biller, d := finishedSearch(t)
	if closed, delivered := biller.state(d.ID); !closed || delivered {
		t.Fatalf("a search with no results must be refunded: closed=%v delivered=%v", closed, delivered)
	}
}

func TestAPlanThatUsesASearchKeepsItsCharge(t *testing.T) {
	svc, biller, d := finishedSearch(t, json.RawMessage(tiktokRow))
	if err := svc.Delivered(context.Background(), alice, d.ID); err != nil {
		t.Fatal(err)
	}
	if closed, delivered := biller.state(d.ID); !closed || !delivered {
		t.Fatalf("closed=%v delivered=%v", closed, delivered)
	}
}

type hangUpRepo struct {
	*memRepo
	hangUp context.CancelFunc
}

func (r hangUpRepo) Create(ctx context.Context, d Discovery) (Discovery, error) {
	created, err := r.memRepo.Create(ctx, d)
	r.hangUp()
	return created, err
}

func TestASearchIsChargedEvenWhenTheCallerHangsUpAfterItIsQueued(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	repo, biller := newMemRepo(), newFakeBiller()
	svc := NewService(hangUpRepo{memRepo: repo, hangUp: cancel}, nil).WithBiller(biller)

	d, err := svc.Create(ctx, alice, Params{Platform: video.TikTok, Query: "cats"})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if !biller.reserved[d.ID] {
		t.Fatal("the search is queued for a worker, so it must be paid for even though the caller hung up")
	}
}

func TestAnEmptySearchReadBeforeItsRefundIsStillRefunded(t *testing.T) {
	repo, biller := newMemRepo(), newFakeBiller()
	svc := NewService(repo, nil).WithBiller(biller)
	ctx := context.Background()
	d, err := svc.Create(ctx, alice, Params{Platform: video.TikTok, Query: "cats"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Complete(ctx, d.ID, nil); err != nil {
		t.Fatal(err)
	}
	if _, _, err := svc.Videos(ctx, alice, d.ID, 10, 0); err != nil {
		t.Fatal(err)
	}
	if closed, delivered := biller.state(d.ID); !closed || delivered {
		t.Fatalf("closed=%v delivered=%v", closed, delivered)
	}
}
