package discovery

import (
	"slices"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

func clip(id, caption string, views, likes int64, tags ...string) video.Video {
	return video.Video{SourceID: id, Caption: caption, ViewCount: &views, LikeCount: &likes, Hashtags: tags}
}

func ids(vs []video.Video) []string {
	out := make([]string, len(vs))
	for i, v := range vs {
		out[i] = v.SourceID
	}
	return out
}

func TestSearchResultsMatchTheSearchAndTheMostWatchedComeFirst(t *testing.T) {
	got := ids(Rank("home baking tips", "", []video.Video{
		clip("dance", "new dance challenge", 9_000_000, 900_000),
		clip("small", "Baking at home on a Sunday", 1_200, 90),
		clip("big", "sourdough", 450_000, 30_000, "homebaking", "baking"),
		clip("half", "baking a cake for my sister", 80_000, 4_000),
		clip("tie", "Home baking, cookies", 1_200, 300),
	}))
	want := []string{"big", "tie", "small", "half"}
	if len(got) != len(want) {
		t.Fatalf("off-topic videos are dropped however popular: %v", got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("both words first, then by views, likes break ties: got %v want %v", got, want)
		}
	}
}

func TestASearchNothingMatchesStillShowsResults(t *testing.T) {
	got := ids(Rank("#zzqx", "", []video.Video{clip("a", "cats", 10, 1), clip("b", "dogs", 500, 1)}))
	if len(got) != 2 || got[0] != "b" {
		t.Fatalf("kept and ordered by views: %v", got)
	}
}

func TestPluralSearchesFindSingularCaptions(t *testing.T) {
	got := ids(Rank("wedding cakes", "", []video.Video{clip("a", "my wedding cake", 10, 1), clip("b", "lunch", 99, 1)}))
	if len(got) != 1 || got[0] != "a" {
		t.Fatalf("%v", got)
	}
}

func TestRankingFiftyVideosIsInstant(t *testing.T) {
	videos := make([]video.Video, 50)
	for i := range videos {
		videos[i] = clip("v", "home baking sourdough loaf with a long caption about the crumb and the oven", int64(i*997%50), int64(i), "baking", "bread", "homebaking")
	}
	start := time.Now()
	for range 100 {
		Rank("home baking tips", "", videos)
	}
	if each := time.Since(start) / 100; each > time.Millisecond {
		t.Fatalf("ranking 50 videos took %v; it must stay under 1ms", each)
	}
}

func TestVideosAboutTheirIndustryRankAboveEquallyMatchingOnes(t *testing.T) {
	got := ids(Rank("morning routine", "Bakery", []video.Video{
		clip("gym", "my morning routine at the gym", 900_000, 1),
		clip("bake", "morning routine in our bakery", 2_000, 1),
		clip("off", "bakery tour", 5_000_000, 1),
	}))
	if len(got) != 2 || got[0] != "bake" || got[1] != "gym" {
		t.Fatalf("the search still decides what is shown; the industry only orders it: %v", got)
	}
}

func TestWithoutTheCheckAHugeVideoSharingOneWordStillLosesToTheBusiness(t *testing.T) {
	got := ids(Rank("cup", "Corporate gifting", []video.Video{
		clip("song", "Cup song tutorial", 13_500_000, 1),
		clip("a", "engraved cup, a corporate gift", 900, 1),
		clip("b", "cups for corporate events", 800, 1),
		clip("c", "gifting a branded cup", 700, 1),
	}))
	if len(got) != 3 || slices.Contains(got, "song") {
		t.Fatalf("%v", got)
	}
}

func TestAListedIndustryNeverHidesVideosAboutTheSearch(t *testing.T) {
	got := Rank("cake", "Hospitality & food", []video.Video{clip("a", "cake food", 1, 1), clip("b", "food cake", 1, 1), clip("c", "cake, food", 1, 1), clip("d", "wedding cake", 9, 1)})
	if len(got) != 4 {
		t.Fatalf("%v", ids(got))
	}
}

func TestVideosFromTheBusinessComeBeforeJokesThatOnlySayTheWord(t *testing.T) {
	videos := []video.Video{clip("joke", "funny coffee cup", 2_400_000, 1), clip("mug", "Mug for corporate gifting", 101_300, 1)}
	if got := ids(businessFirst("cup", "Corporate gifting", videos)); got[0] != "mug" {
		t.Fatalf("%v", got)
	}
	if got := ids(businessFirst("cup", "Ecommerce & retail", videos)); got[0] != "joke" {
		t.Fatalf("a listed industry leaves the order to the search: %v", got)
	}
}
