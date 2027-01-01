package discovery

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"regexp"
	"strings"
	"testing"

	"google.golang.org/genai"

	"github.com/Ferousco-dev/beyond-social/server/internal/apify"
	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

type fakeReader struct {
	answer string
	err    error
	asked  string
}

func (f *fakeReader) GenerateJSON(_ context.Context, _, user string, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	f.asked = user
	return []byte(f.answer), gemini.Usage{}, f.err
}

var gifting = []json.RawMessage{
	json.RawMessage(`{"id":"song","text":"Cup song, when I am gone","webVideoUrl":"https://www.tiktok.com/@a/video/1","playCount":13500000}`),
	json.RawMessage(`{"id":"gift","text":"Engraved tumblers for a client event","webVideoUrl":"https://www.tiktok.com/@a/video/2","playCount":900}`),
	json.RawMessage(`{"id":"box","text":"Packing cup gift sets","webVideoUrl":"https://www.tiktok.com/@a/video/3","playCount":4000}`),
}

func searched(t *testing.T, reader *fakeReader) (*fakeAPI, Discovery, []string) {
	t.Helper()
	repo := newMemRepo()
	api := &fakeAPI{run: apify.Run{ID: "run1", Status: apify.StatusSucceeded, DefaultDatasetID: "ds1"}, rows: gifting}
	proc, _ := newProc(repo, api)
	proc.WithReader(reader)
	d, err := NewService(repo, nil).Create(context.Background(), alice, Params{Platform: video.TikTok, Query: "cup", Industry: "Corporate gifting"})
	if err != nil {
		t.Fatal(err)
	}
	proc.Handle(context.Background(), d)
	proc.Handle(context.Background(), repo.rows[d.ID])
	return api, repo.rows[d.ID], ids(repo.videos[d.ID])
}

func TestDiscoverShowsOnlyVideosAboutTheSearchForThatBusiness(t *testing.T) {
	reader := &fakeReader{answer: `{"videos":[3,2,2,99,0,-4]}`}
	api, d, got := searched(t, reader)
	if d.Status != StatusCompleted || strings.Join(got, " ") != "box gift" {
		t.Fatalf("the cup song has 13 million views and nothing to do with gifting: %v %+v", got, d)
	}
	if !strings.Contains(reader.asked, "Business: Corporate gifting") || !strings.Contains(reader.asked, "1. Cup song") {
		t.Fatalf("asked %q", reader.asked)
	}
	if q := api.input.(map[string]any)["searchQueries"].([]string)[0]; q != "cup corporate gifting" {
		t.Fatalf("searched %q", q)
	}
}

func TestDiscoverShowsNothingRatherThanUnrelatedVideos(t *testing.T) {
	if _, d, got := searched(t, &fakeReader{answer: `{"videos":[]}`}); d.Status != StatusCompleted || len(got) != 0 {
		t.Fatalf("%v %+v", got, d)
	}
}

func TestDiscoverStillAnswersWhenTheCheckFails(t *testing.T) {
	for _, reader := range []*fakeReader{{err: errors.New("busy")}, {answer: "not json"}, {answer: "{}"}} {
		if _, d, got := searched(t, reader); d.Status != StatusCompleted || strings.Join(got, " ") != "song box" {
			t.Fatalf("the words in the captions decide: %v %+v", got, d)
		}
	}
}

func TestASearchWithNoBusinessIsNeverEmptiedByTheCheck(t *testing.T) {
	proc := NewProcessor(nil, nil, apify.Actors{}, nil).WithReader(&fakeReader{answer: `{"videos":[]}`})
	if _, ok := proc.relevant(context.Background(), Discovery{Query: "property agent home tour"}, []video.Video{{Caption: "home tour"}}); ok {
		t.Fatal("the words decide, so the weekly examples are not lost to one empty answer")
	}
}

func TestEveryIndustryInTheWebsitesListIsKnownToBeWide(t *testing.T) {
	page, err := os.ReadFile("../../../client/src/features/auth/schemas.ts")
	if err != nil {
		t.Fatal(err)
	}
	_, list, _ := strings.Cut(string(page), "export const INDUSTRIES = [")
	list, _, _ = strings.Cut(list, "]")
	names := regexp.MustCompile(`"([^"]+)"`).FindAllStringSubmatch(list, -1)
	if len(names) < 5 {
		t.Fatalf("the list was not found: %q", list)
	}
	for _, name := range names {
		if trade(name[1]) != "" {
			t.Errorf("%q would be added to every search made under it", name[1])
		}
	}
}

func TestOnlyABusinessTypedByHandIsAddedToTheSearch(t *testing.T) {
	for industry, want := range map[string]string{"Real estate": "", "ecommerce & retail": "", "": "", " Corporate  gifting ": "Corporate gifting"} {
		if got := trade(industry); got != want {
			t.Fatalf("%q: %q", industry, got)
		}
	}
}
