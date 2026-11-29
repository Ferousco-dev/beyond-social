package scenes

import "testing"

func shots(n int) []Shot {
	out := make([]Shot, n)
	for i := range out {
		out[i] = Shot{Seconds: 4, Beat: BeatProduct, Framing: "medium", Action: "A hand holds the bottle"}
	}
	return out
}

func sum(p Plan) int {
	total := 0
	for _, s := range p.Shots {
		total += s.Seconds
	}
	return total
}

// A clip of several cuts keeps each cut within the model's shot limits; a
// single shot is sent as one prompt and may run the whole clip.
func TestEveryPlanAddsUpToTheChosenLength(t *testing.T) {
	for _, total := range []int{5, 8, 10, 15} {
		for n := 1; n <= 8; n++ {
			p := Fit(Plan{Shots: shots(n)}, total, true)
			if sum(p) != total {
				t.Fatalf("%d shots for %ds add up to %d", n, total, sum(p))
			}
			for i, s := range p.Shots {
				if len(p.Shots) > 1 && (s.Seconds < MinShotSeconds || s.Seconds > MaxShotSeconds) {
					t.Fatalf("%ds, shot %d runs %ds, outside %d to %d", total, i, s.Seconds, MinShotSeconds, MaxShotSeconds)
				}
			}
		}
	}
}

func TestAShortClipCarriesOnlyTheCutsItCanShow(t *testing.T) {
	cases := map[int]int{5: 1, 8: 2, 10: 3, 15: 3}
	for total, most := range cases {
		if got := len(Fit(Plan{Shots: shots(8)}, total, false).Shots); got > most {
			t.Errorf("%ds got %d cuts, at most %d read on a phone", total, got, most)
		}
	}
}

func TestTheOpeningIsAShortHookAndTheCloseIsTheCallToAction(t *testing.T) {
	plan := Plan{Shots: []Shot{
		{Seconds: 6, Beat: "product", Action: "Slow pan across the shop"},
		{Seconds: 4, Beat: "proof", Action: "A customer smiles at her skin in a mirror"},
		{Seconds: 5, Beat: "offer", Action: "The owner holds up the bottle"},
		{Seconds: 3, Beat: "proof", Action: "Close on the label"},
		{Seconds: 3, Beat: "offer", Action: "She points at the camera"},
	}}
	p := Fit(plan, 15, true)
	if p.Shots[0].Beat != BeatHook || p.Shots[0].Seconds > MaxHookSeconds {
		t.Fatalf("the opening must be a hook of at most %ds, got %+v", MaxHookSeconds, p.Shots[0])
	}
	if last := p.Shots[len(p.Shots)-1]; last.Beat != BeatCTA || last.Action != "She points at the camera" {
		t.Fatalf("the close must be the last shot the AI wrote, as the call to action, got %+v", last)
	}
}

func TestEmptyShotsAndUnknownWordsAreCleanedUp(t *testing.T) {
	p := Fit(Plan{Continuity: "  Ada, 30s, green apron, bright bakery  ", Shots: []Shot{
		{Action: "  "},
		{Seconds: 3, Beat: "teaser", Framing: "drone", Action: "A tray of fresh loaves comes out of the oven"},
	}}, 5, true)
	if len(p.Shots) != 1 || p.Shots[0].Framing != "medium" || p.Shots[0].Beat != BeatHook || p.Shots[0].Seconds != 5 {
		t.Fatalf("got %+v", p.Shots)
	}
	if p.Continuity != "Ada, 30s, green apron, bright bakery" {
		t.Fatalf("continuity = %q", p.Continuity)
	}
	if got := Fit(Plan{}, 10, true); len(got.Shots) != 0 {
		t.Fatal("no shots in, no shots out")
	}
}

func TestTheFormStillGetsItsSceneLinesAndDialogue(t *testing.T) {
	p := Plan{Shots: []Shot{{Action: "She opens the jar", Says: "Dry skin by noon?"}, {Action: "She smiles", Says: ""}, {Action: "Close on the jar", Says: "Try it today."}}}
	if Lines(p) != "She opens the jar\nShe smiles\nClose on the jar" {
		t.Fatalf("lines = %q", Lines(p))
	}
	if Spoken(p) != "Dry skin by noon? Try it today." {
		t.Fatalf("spoken = %q", Spoken(p))
	}
}
