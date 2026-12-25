package httpserver

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/autofill"
)

type slowAutofill struct {
	fakeAutofill
	calls *atomic.Int32
}

func (f slowAutofill) Fill(context.Context, string, string, int, []string, string) (autofill.Brief, error) {
	f.calls.Add(1)
	time.Sleep(50 * time.Millisecond)
	return autofill.Brief{Title: "Cake"}, f.err
}

func askBrief(h *harness, token, key string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/compose/brief", strings.NewReader(`{"idea":"a cake promo","seconds":8}`))
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", key)
	res := httptest.NewRecorder()
	h.handler.ServeHTTP(res, req)
	return res
}

// A refresh while the script is being written asks for the same brief again.
// However many ask, it is written and charged once.
func TestTheSameBriefAskedForManyTimesIsWrittenAndChargedOnce(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	calls, biller := &atomic.Int32{}, &fakeBiller{}
	h.deps.Autofill, h.deps.AutofillBiller = slowAutofill{calls: calls}, biller
	h.rebuild()
	a := h.token(t, alice)

	var racers sync.WaitGroup
	for range 20 {
		racers.Go(func() {
			if res := askBrief(h, a, "one-video"); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "Cake") {
				t.Errorf("got %d %s", res.Code, res.Body)
			}
		})
	}
	racers.Wait()
	if calls.Load() != 1 || len(biller.closed) != 1 {
		t.Fatalf("written %d times, charged %d times", calls.Load(), len(biller.closed))
	}

	askBrief(h, a, "another-video")
	askBrief(h, h.token(t, bob), "one-video")
	if calls.Load() != 3 {
		t.Fatalf("another video and another person each get their own: written %d times", calls.Load())
	}
}

// A brief that failed was refunded, so asking again must write one.
func TestABriefThatFailedIsWrittenWhenAskedAgain(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	calls := &atomic.Int32{}
	h.deps.Autofill, h.deps.AutofillBiller = slowAutofill{fakeAutofill{err: autofill.ErrUnavailable}, calls}, &fakeBiller{}
	h.rebuild()
	a := h.token(t, alice)
	for range 2 {
		if res := askBrief(h, a, "one-video"); res.Code != http.StatusBadGateway {
			t.Fatalf("got %d", res.Code)
		}
	}
	if calls.Load() != 2 {
		t.Fatalf("written %d times", calls.Load())
	}
}
