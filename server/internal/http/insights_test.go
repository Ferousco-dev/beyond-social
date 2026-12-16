package httpserver

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/insights"
	"github.com/Ferousco-dev/beyond-social/server/internal/social"
)

type fakeInsights struct {
	latest  insights.Metrics
	history []insights.Metrics
	slots   []insights.Slot
	err     error
	empty   bool
}

func (f *fakeInsights) Latest(_ context.Context, _, _ string) (insights.Metrics, error) {
	if f.err != nil {
		return insights.Metrics{}, f.err
	}
	if f.empty {
		return insights.Metrics{}, insights.ErrNoMetrics
	}
	return f.latest, nil
}

func (f *fakeInsights) History(_ context.Context, _, _ string) ([]insights.Metrics, error) {
	if f.err != nil {
		return nil, f.err
	}
	return f.history, nil
}

func (f *fakeInsights) Recommend(_ context.Context, _ string, _ social.Platform) ([]insights.Slot, error) {
	if f.err != nil {
		return nil, f.err
	}
	return f.slots, nil
}

func insightsHarness(t *testing.T, svc *fakeInsights) *harness {
	t.Helper()
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.Insights = svc
	h.rebuild()
	return h
}

const metricPostID = "70000000-0000-4000-8000-000000000001"

func TestPostMetrics(t *testing.T) {
	h := insightsHarness(t, &fakeInsights{
		latest:  insights.Metrics{PostID: metricPostID, Views: 100, Likes: 10},
		history: []insights.Metrics{{PostID: metricPostID, Views: 50}},
	})
	token := h.token(t, alice)

	res := h.get("/api/v1/posts/"+metricPostID+"/metrics", token)
	if res.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", res.Code, res.Body)
	}
	if res := h.get("/api/v1/posts/"+metricPostID+"/metrics", ""); res.Code != http.StatusUnauthorized {
		t.Errorf("missing token: expected 401, got %d", res.Code)
	}
	if res := h.get("/api/v1/posts/nope/metrics", token); res.Code != http.StatusNotFound {
		t.Errorf("malformed id: expected 404, got %d", res.Code)
	}

	empty := insightsHarness(t, &fakeInsights{empty: true})
	res = empty.get("/api/v1/posts/"+metricPostID+"/metrics", empty.token(t, alice))
	if res.Code != http.StatusOK {
		t.Fatalf("no metrics yet: expected 200, got %d", res.Code)
	}
}

func TestInsightSlots(t *testing.T) {
	h := insightsHarness(t, &fakeInsights{
		slots: []insights.Slot{{Weekday: time.Monday, Hour: 18, Score: 0.11, Posts: 3}},
	})
	token := h.token(t, alice)

	res := h.get("/api/v1/insights/slots?platform=youtube", token)
	if res.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", res.Code, res.Body)
	}
	if res := h.get("/api/v1/insights/slots?platform=myspace", token); res.Code != http.StatusBadRequest {
		t.Errorf("bad platform: expected 400, got %d", res.Code)
	}
	if res := h.get("/api/v1/insights/slots", token); res.Code != http.StatusBadRequest {
		t.Errorf("missing platform: expected 400, got %d", res.Code)
	}

	thin := insightsHarness(t, &fakeInsights{})
	res = thin.get("/api/v1/insights/slots?platform=tiktok", thin.token(t, alice))
	if res.Code != http.StatusOK {
		t.Fatalf("thin history: expected 200 with empty slots, got %d", res.Code)
	}
}

func (f *fakeInsights) Recent(_ context.Context, _ string, _ int) (map[string][]insights.Metrics, error) {
	if len(f.history) == 0 {
		return map[string][]insights.Metrics{}, nil
	}
	return map[string][]insights.Metrics{f.latest.PostID: f.history}, nil
}

// The analytics page reads these names; without them it showed 0 views for every post.
func TestMetricsAreSentWithTheNamesTheSiteReads(t *testing.T) {
	snapshot := insights.Metrics{PostID: metricPostID, Views: 100, Likes: 10, Comments: 2, Shares: 1, CollectedAt: time.Date(2026, 12, 16, 9, 0, 0, 0, time.UTC)}
	h := insightsHarness(t, &fakeInsights{latest: snapshot, history: []insights.Metrics{snapshot}})
	token := h.token(t, alice)
	names := []string{"post_id", "views", "likes", "comments", "shares", "collected_at"}

	var one struct {
		Data struct {
			Latest  map[string]any   `json:"latest"`
			History []map[string]any `json:"history"`
		} `json:"data"`
	}
	if err := json.Unmarshal(h.get("/api/v1/posts/"+metricPostID+"/metrics", token).Body.Bytes(), &one); err != nil || len(one.Data.History) != 1 {
		t.Fatalf("one post: %v %+v", err, one)
	}
	var recent struct {
		Data map[string]struct {
			Latest map[string]any `json:"latest"`
		} `json:"data"`
	}
	if err := json.Unmarshal(h.get("/api/v1/post-metrics", token).Body.Bytes(), &recent); err != nil || len(recent.Data) != 1 {
		t.Fatalf("recent: %v %+v", err, recent)
	}
	for _, sent := range []map[string]any{one.Data.Latest, one.Data.History[0], recent.Data[metricPostID].Latest} {
		for _, name := range names {
			if _, ok := sent[name]; !ok {
				t.Errorf("the site reads %q, but the API does not send it: %v", name, sent)
			}
		}
	}
	if one.Data.Latest["views"] != float64(100) {
		t.Errorf("views: got %v", one.Data.Latest["views"])
	}
}
