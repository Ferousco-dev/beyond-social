package autofill

import (
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/scenes"
)

func planned() Brief {
	return Brief{
		Seconds:    10,
		CTA:        "Shop now, link in bio",
		Dialogue:   "Dry skin by noon? Two drops every morning fixes it.",
		Scenes:     "whatever the model wrote",
		Continuity: "Ada, early 30s, white tee, sunny bathroom",
		Shots: []scenes.Shot{
			{Seconds: 3, Beat: "hook", Framing: "close-up", Action: "Ada pats dry cheeks in the mirror", Says: "Dry skin by noon?"},
			{Seconds: 4, Beat: "product", Framing: "detail", Action: "Two drops fall onto her fingertips", Says: "Two drops every morning fixes it."},
			{Seconds: 3, Beat: "cta", Framing: "medium", Action: "She smiles and holds the bottle up", Says: ""},
		},
	}
}

func TestASoundPlanIsKeptAndTheFormShowsItsShots(t *testing.T) {
	b := planShots(planned())
	if len(b.Shots) != 3 || b.Shots[0].Beat != scenes.BeatHook || b.Shots[2].Beat != scenes.BeatCTA {
		t.Fatalf("plan = %+v", b.Shots)
	}
	if b.Scenes != "Ada pats dry cheeks in the mirror\nTwo drops fall onto her fingertips\nShe smiles and holds the bottle up" {
		t.Fatalf("the form's scene lines must be the shots, got %q", b.Scenes)
	}
	if b.Continuity == "" {
		t.Fatal("continuity must be kept")
	}
}

func TestAPlanThatWouldSayDifferentWordsIsDropped(t *testing.T) {
	b := planned()
	b.Shots[1].Says = "Our serum is the best in the world."
	got := planShots(b)
	if got.Shots != nil || got.Scenes != "whatever the model wrote" {
		t.Fatalf("the plan must be dropped and the brief left as written, got shots=%+v scenes=%q", got.Shots, got.Scenes)
	}
}

func TestLongVideosAreNotPlannedAsCuts(t *testing.T) {
	b := planned()
	b.Seconds = 30
	if got := planShots(b); got.Shots != nil {
		t.Fatalf("a 30 second video is split into parts elsewhere, got %+v", got.Shots)
	}
}
