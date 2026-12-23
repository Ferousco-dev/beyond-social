package httpserver

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/autofill"
	"github.com/Ferousco-dev/beyond-social/server/internal/series"
)

const seriesID = "92000000-0000-4000-8000-000000000001"

type fakeSeries struct {
	owner    map[string]string
	episodes int
}

func (f *fakeSeries) List(_ context.Context, userID string) ([]series.Series, error) {
	out := []series.Series{}
	for id, owner := range f.owner {
		if owner == userID {
			out = append(out, series.Series{ID: id, Name: "Bakery days", Look: "Ada in her bakery", AspectRatio: "9:16"})
		}
	}
	return out, nil
}

func (f *fakeSeries) Create(_ context.Context, userID, name, look, ratio string) (series.Series, error) {
	if strings.TrimSpace(name) == "" {
		return series.Series{}, series.ErrInvalid
	}
	f.owner[seriesID] = userID
	return series.Series{ID: seriesID, Name: name, Look: look, AspectRatio: ratio}, nil
}

func (f *fakeSeries) Delete(_ context.Context, userID, id string) error {
	if f.owner[id] != userID {
		return series.ErrNotFound
	}
	delete(f.owner, id)
	return nil
}

func (f *fakeSeries) AddEpisode(_ context.Context, userID, id, _, summary string) (series.Episode, error) {
	if f.owner[id] != userID {
		return series.Episode{}, series.ErrNotFound
	}
	f.episodes++
	return series.Episode{Number: f.episodes, Summary: summary}, nil
}

func (f *fakeSeries) Story(_ context.Context, userID, id string) (series.Story, error) {
	if f.owner[id] != userID {
		return series.Story{}, series.ErrNotFound
	}
	return series.Story{Name: "Bakery days", Look: "Ada in her bakery", Next: 2, Earlier: []series.Episode{{Number: 1, Summary: "Ada opens the shop"}}}, nil
}

func TestOnlyTheOwnerSeesAddsToAndRemovesTheirSeries(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.Series = &fakeSeries{owner: map[string]string{seriesID: alice}}
	h.rebuild()
	mine, theirs := h.token(t, alice), h.token(t, bob)

	if res := h.get("/api/v1/series", ""); res.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous: %d", res.Code)
	}
	if res := h.get("/api/v1/series", mine); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "Bakery days") {
		t.Fatalf("the owner sees their series: %d %s", res.Code, res.Body)
	}
	if res := h.get("/api/v1/series", theirs); strings.Contains(res.Body.String(), "Bakery days") {
		t.Fatalf("someone else saw the series: %s", res.Body)
	}
	episode := `{"key":"93000000-0000-4000-8000-000000000001","summary":"The oven breaks"}`
	if res := send(h, http.MethodPost, "/api/v1/series/"+seriesID+"/episodes", theirs, episode); res.Code != http.StatusNotFound {
		t.Fatalf("someone else added an episode: %d", res.Code)
	}
	if res := send(h, http.MethodPost, "/api/v1/series/"+seriesID+"/episodes", mine, episode); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"number":1`) {
		t.Fatalf("the owner adds an episode: %d %s", res.Code, res.Body)
	}
	if res := send(h, http.MethodDelete, "/api/v1/series/"+seriesID, theirs, ""); res.Code != http.StatusNotFound {
		t.Fatalf("someone else removed it: %d", res.Code)
	}
	if res := send(h, http.MethodPost, "/api/v1/series", mine, `{"name":" ","look":"Ada","aspect_ratio":"9:16"}`); res.Code != http.StatusBadRequest {
		t.Fatalf("a series with no name: %d", res.Code)
	}
	if res := send(h, http.MethodDelete, "/api/v1/series/"+seriesID, mine, ""); res.Code != http.StatusNoContent {
		t.Fatalf("the owner removes it: %d", res.Code)
	}
}

type episodeAutofill struct {
	fakeAutofill
	got   *autofill.Episode
	calls *int
}

func (f episodeAutofill) Fill(ctx context.Context, _, _ string, _ int, _ []string, _ string) (autofill.Brief, error) {
	*f.calls++
	*f.got, _ = autofill.EpisodeFrom(ctx)
	return autofill.Brief{Title: "Next"}, nil
}

func TestTheNextEpisodeIsWrittenOnlyFromThePersonsOwnSeries(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	var got autofill.Episode
	calls := 0
	biller := &fakeBiller{}
	h.deps.Autofill = episodeAutofill{got: &got, calls: &calls}
	h.deps.AutofillBiller = biller
	h.deps.Series = &fakeSeries{owner: map[string]string{seriesID: alice}}
	h.rebuild()
	body := `{"idea":"a stranger fixes the oven","series_id":"` + seriesID + `"}`
	if res := send(h, http.MethodPost, "/api/v1/compose/brief", h.token(t, bob), body); res.Code != http.StatusNotFound || calls != 0 {
		t.Fatalf("someone else wrote from the series: status %d, %d writer calls", res.Code, calls)
	}
	if res := send(h, http.MethodPost, "/api/v1/compose/brief", h.token(t, alice), body); res.Code != http.StatusOK {
		t.Fatalf("the owner: %d %s", res.Code, res.Body)
	}
	if got.Look != "Ada in her bakery" || got.Number != 2 || len(got.Earlier) != 1 || got.Earlier[0].Summary != "Ada opens the shop" {
		t.Fatalf("the writer gets the series' look and story: %+v", got)
	}
}
