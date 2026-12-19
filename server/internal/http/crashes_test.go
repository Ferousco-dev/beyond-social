package httpserver

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
)

type crashStore struct {
	mu    sync.Mutex
	saved []alerts.Alert
	got   chan struct{}
}

func newCrashStore() *crashStore { return &crashStore{got: make(chan struct{}, 64)} }

func (s *crashStore) Record(_ context.Context, a alerts.Alert) (alerts.Alert, bool, error) {
	s.mu.Lock()
	s.saved = append(s.saved, a)
	s.mu.Unlock()
	s.got <- struct{}{}
	return a, false, nil
}
func (s *crashStore) List(context.Context, bool, int) ([]alerts.Alert, error) { return nil, nil }
func (s *crashStore) Resolve(context.Context, string) (bool, error)           { return false, nil }
func (s *crashStore) ResolveProvider(context.Context, string) (int, error)    { return 0, nil }
func (s *crashStore) alerts() []alerts.Alert {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]alerts.Alert(nil), s.saved...)
}
func (s *crashStore) wait(t *testing.T) {
	t.Helper()
	select {
	case <-s.got:
	case <-time.After(2 * time.Second):
		t.Fatal("no alert was recorded")
	}
}

func TestAServerErrorRaisesAnAlertForItsRoute(t *testing.T) {
	store := newCrashStore()
	h := newHarness(t, &fakeRepo{getErr: errors.New("connection reset")}, fakePinger{})
	h.deps.Alerts = alerts.NewService(store, nil)
	h.rebuild()

	res := h.get("/api/v1/jobs/11111111-1111-4111-8111-111111111111", h.token(t, alice))
	if res.Code != http.StatusInternalServerError {
		t.Fatalf("status %d, want 500", res.Code)
	}
	store.wait(t)
	got := store.alerts()[0]
	if got.Kind != alerts.KindServerError || got.Provider != "GET /api/v1/jobs/{id}" || got.Message != "connection reset" || got.UserID != alice {
		t.Fatalf("alert %+v: want server_error on the route pattern with the cause and the person", got)
	}
}

func TestARequestThePersonLeftRaisesNoAlert(t *testing.T) {
	store := newCrashStore()
	app := &App{deps: Deps{Alerts: alerts.NewService(store, nil)}}
	failing := app.withCrashReports(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	failing.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/v1/jobs", nil).WithContext(ctx))
	time.Sleep(50 * time.Millisecond)
	if n := len(store.alerts()); n != 0 {
		t.Fatalf("a closed page is not a server error, got %d alerts", n)
	}

	failing.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/v1/jobs", nil))
	store.wait(t)
}

func TestARequestThatSucceedsRaisesNoAlert(t *testing.T) {
	store := newCrashStore()
	h := newHarness(t, &fakeRepo{rows: sampleJobs()}, fakePinger{})
	h.deps.Alerts = alerts.NewService(store, nil)
	h.rebuild()

	if res := h.get("/api/v1/jobs", h.token(t, alice)); res.Code != http.StatusOK {
		t.Fatalf("status %d", res.Code)
	}
	time.Sleep(50 * time.Millisecond)
	if n := len(store.alerts()); n != 0 {
		t.Fatalf("want no alert, got %d", n)
	}
}

func TestAPageErrorIsRecordedWithoutIdsAndIsCapped(t *testing.T) {
	store := newCrashStore()
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.Alerts = alerts.NewService(store, nil)
	h.rebuild()
	token := h.token(t, alice)

	res := h.post("/api/v1/page-errors", token, `{"page":"/editor/3f2a9c1e-8b7d-4e5f-9a0b-1c2d3e4f5a6b?x=1","message":"TypeError: boom","digest":"abc"}`)
	if res.Code != http.StatusAccepted {
		t.Fatalf("status %d: %s", res.Code, res.Body.String())
	}
	got := store.alerts()[0]
	if got.Kind != alerts.KindPageError || got.Provider != "/editor/:id" || got.Message != "TypeError: boom (ref abc)" {
		t.Fatalf("alert %+v", got)
	}

	for i := range pageErrorsPerPersonHour + 5 {
		h.post("/api/v1/page-errors", token, fmt.Sprintf(`{"page":"/page-%c","message":"loop"}`, 'a'+i))
	}
	if n := len(store.alerts()); n != pageErrorsPerPersonHour {
		t.Fatalf("one person recorded %d reports in an hour, want the cap of %d", n, pageErrorsPerPersonHour)
	}
}

func TestAPageErrorNeedsSignInAndAPath(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.Alerts = alerts.NewService(newCrashStore(), nil)
	h.rebuild()

	if res := h.post("/api/v1/page-errors", "", `{"page":"/x"}`); res.Code != http.StatusUnauthorized {
		t.Fatalf("signed out: status %d, want 401", res.Code)
	}
	if res := h.post("/api/v1/page-errors", h.token(t, alice), `{"page":"https://evil.example"}`); res.Code != http.StatusBadRequest {
		t.Fatalf("not a path: status %d, want 400", res.Code)
	}
}
