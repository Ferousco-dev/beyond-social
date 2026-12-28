package funds

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"
)

type account struct {
	left    float64
	leftErr error
	waiting []Need
	started map[string]bool
	told    int
}

func (a *account) guard() *Guard {
	return &Guard{
		Left: func(context.Context) (float64, error) { return a.left, a.leftErr },
		Price: func(_ context.Context, n Need) (float64, error) {
			return float64(n.ClipSeconds*41 + n.TalkSeconds*10), nil
		},
		Waiting: func(context.Context, string) ([]Need, error) { return a.waiting, nil },
		Started: func(_ context.Context, _ string, keys []string) (bool, error) {
			for _, k := range keys {
				if a.started[k] {
					return true, nil
				}
			}
			return false, nil
		},
		Short: func(context.Context, *ShortError) { a.told++ },
	}
}

func ask(seconds int, keys ...string) Request {
	return Request{UserID: "u", Need: Need{ClipSeconds: seconds}, Keys: keys}
}

func TestAVideoTheAccountCannotFinishIsNeverBegun(t *testing.T) {
	a := &account{left: 510}
	err := a.guard().Check(context.Background(), ask(15, "k"))
	var short *ShortError
	if !errors.Is(err, ErrShort) || !errors.As(err, &short) || short.Left != 510 || a.told != 1 {
		t.Fatalf("510 credits began a 15 second video: %v, told %d", err, a.told)
	}
	a.left = 700
	if err := a.guard().Check(context.Background(), ask(15, "k")); err != nil {
		t.Fatalf("a video that can be paid for was refused: %v", err)
	}
}

func TestPartsOtherVideosStillNeedAreNotSpentTwice(t *testing.T) {
	a := &account{left: 700, waiting: []Need{{ClipSeconds: 5}}}
	if err := a.guard().Check(context.Background(), ask(15, "k")); !errors.Is(err, ErrShort) {
		t.Fatalf("credits another video needs were promised again: %v", err)
	}
}

func TestAVideoAlreadyBegunIsNeverStoppedHere(t *testing.T) {
	a := &account{left: 0, started: map[string]bool{"first": true}}
	if err := a.guard().Check(context.Background(), ask(15, "first", "second")); err != nil {
		t.Fatalf("the rest of a paid video was refused: %v", err)
	}
}

func TestABalanceThatCannotBeReadStopsNobody(t *testing.T) {
	a := &account{leftErr: errors.New("down")}
	if err := a.guard().Check(context.Background(), ask(15, "k")); err != nil {
		t.Fatalf("an unread balance refused a video: %v", err)
	}
}

func TestOneOfManyStartsAtOnceGetsTheLastCredits(t *testing.T) {
	a := &account{left: 700}
	g := a.guard()
	var wg sync.WaitGroup
	var mu sync.Mutex
	passed := 0
	for i := range 20 {
		wg.Go(func() {
			if g.Check(context.Background(), ask(15, string(rune('a'+i)))) == nil {
				mu.Lock()
				passed++
				mu.Unlock()
			}
		})
	}
	wg.Wait()
	if passed != 1 {
		t.Fatalf("%d videos were promised credits for one", passed)
	}
}

func TestAskingAgainForTheSameVideoIsNotCountedTwice(t *testing.T) {
	now := time.Now()
	a := &account{left: 700}
	g := a.guard()
	g.Now = func() time.Time { return now }
	for range 2 {
		if err := g.Check(context.Background(), ask(15, "k")); err != nil {
			t.Fatalf("the same video was counted twice: %v", err)
		}
	}
	if err := g.Check(context.Background(), ask(15, "other")); !errors.Is(err, ErrShort) {
		t.Fatal("a promise made a moment ago was forgotten")
	}
	now = now.Add(holdFor)
	if err := g.Check(context.Background(), ask(15, "other")); err != nil {
		t.Fatalf("a promise never ran out: %v", err)
	}
}
