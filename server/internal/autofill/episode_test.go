package autofill

import (
	"context"
	"strings"
	"testing"
)

func TestTheNextEpisodeIsWrittenFromTheStorySoFarAndKeepsTheCast(t *testing.T) {
	m := &stubModel{reply: `{"title":"t","dialogue":"Hello there.","seconds":10,"continuity":"someone else"}`}
	ctx := AsEpisode(context.Background(), Episode{
		Series: "Bakery days", Look: "Ada, 30s, flour on her apron, in her small corner bakery", Number: 3,
		Earlier: []Earlier{{Number: 1, Summary: "Ada opens the shop"}, {Number: 2, Summary: "The oven breaks"}},
	})
	b, err := NewService(m, stubLibrary{}).Fill(ctx, "u1", "a stranger offers to fix the oven", 0, nil, "")
	if err != nil {
		t.Fatal(err)
	}
	if b.Continuity != "Ada, 30s, flour on her apron, in her small corner bakery" {
		t.Fatalf("the episode's look must be the series' look word for word, got %q", b.Continuity)
	}
	for _, want := range []string{"episode 3", "Bakery days", "Episode 1: Ada opens the shop", "Episode 2: The oven breaks", "flour on her apron"} {
		if !strings.Contains(m.prompt, want) {
			t.Errorf("the writer was not told %q", want)
		}
	}
	if !strings.Contains(m.system, "never retell them") {
		t.Error("the writer was not told to carry the story on")
	}
}

func TestAVideoOutsideASeriesIsWrittenAsBefore(t *testing.T) {
	m := &stubModel{reply: `{"title":"t","dialogue":"Hello there.","seconds":10,"continuity":"someone else"}`}
	if _, err := NewService(m, stubLibrary{}).Fill(context.Background(), "u1", "a coffee video", 0, nil, ""); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(m.prompt, "episode") || strings.Contains(m.system, "series") {
		t.Fatal("a plain video was written as an episode")
	}
}
