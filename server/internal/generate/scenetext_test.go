package generate

import "testing"

func TestPicturesAreDrawnFromWhatTheCameraSeesNotTheBrief(t *testing.T) {
	brief := "Objective: sell more cakes\nPurpose: Promote a product\nTarget audience: busy parents\nFormat for TikTok\nMarket: Singapore\nPart 2 of 4 of one continuous video: the middle.\nA woman lifts a cake in a small bakery\nSays: try it today\nTone: warm\nFeaturing: chocolate cake"
	got := SceneText(brief)
	want := "A woman lifts a cake in a small bakery\nFeaturing: chocolate cake"
	if got != want {
		t.Fatalf("SceneText kept %q, want %q", got, want)
	}
	if SceneText("In a bright kitchen, a man pours coffee") != "In a bright kitchen, a man pours coffee" {
		t.Fatal("a plain scene line is kept as it is")
	}
}
