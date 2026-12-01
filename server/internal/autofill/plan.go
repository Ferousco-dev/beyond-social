package autofill

import (
	"slices"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/scenes"
)

// maxPlannedSeconds is the longest clip planned as cuts: longer videos are
// split into parts elsewhere.
const maxPlannedSeconds = 15

// planShots makes the AI's shot list sound (package scenes) and writes the
// form's scene lines from it, so what the person reads is what is made. The
// list is dropped, and the clip made as one shot as before, when it would not
// say exactly the dialogue the person sees.
func planShots(b Brief) Brief {
	plan := scenes.Plan{Continuity: b.Continuity, Shots: b.Shots}
	offered := b.Openings
	b.Shots, b.Continuity, b.Openings = nil, clip(strings.TrimSpace(b.Continuity), 300), nil
	if b.Seconds > maxPlannedSeconds || len(plan.Shots) == 0 {
		return b
	}
	plan = scenes.Fit(plan, b.Seconds, strings.TrimSpace(b.CTA) != "")
	if len(plan.Shots) == 0 || !sameWords(scenes.Spoken(plan), b.Dialogue) {
		return b
	}
	b.Shots = plan.Shots
	b.Scenes = scenes.Lines(plan)
	b.Openings = openings(offered, b.Hook, plan.Shots[0])
	return b
}

// MaxOpenings is how many other openings a brief offers.
const MaxOpenings = 2

// oneLine folds any run of spaces and line breaks into one space.
func oneLine(s string) string { return strings.Join(strings.Fields(s), " ") }

// openings keeps the other openings that can stand in for the first shot: a
// hook and an action, spoken when the first shot is spoken and silent when it
// is silent, no longer than the words they replace so the clip still fits its
// length, and different from the first shot and from each other.
func openings(offered []Opening, hook string, first scenes.Shot) []Opening {
	words := len(strings.Fields(first.Says))
	key := func(s string) string { return strings.ToLower(oneLine(s)) }
	seen := map[string]bool{key(hook): true, key(first.Action): true}
	kept := []Opening{}
	for _, o := range offered {
		o = Opening{Hook: clip(oneLine(o.Hook), 300), Action: clip(oneLine(o.Action), 240), Says: clip(oneLine(o.Says), 400)}
		said := len(strings.Fields(o.Says))
		switch {
		case o.Hook == "" || o.Action == "" || seen[key(o.Hook)] || seen[key(o.Action)]:
			continue
		case (words == 0) != (said == 0), said > words:
			continue
		}
		seen[key(o.Action)] = true
		seen[strings.ToLower(o.Hook)] = true
		kept = append(kept, o)
		if len(kept) == MaxOpenings {
			break
		}
	}
	return kept
}

// sameWords compares spoken text ignoring case, spacing and punctuation at word edges.
func sameWords(a, b string) bool {
	words := func(s string) []string {
		var out []string
		for _, w := range strings.Fields(strings.ToLower(s)) {
			if w = strings.Trim(w, ".,!?;:\"'"); w != "" {
				out = append(out, w)
			}
		}
		return out
	}
	return slices.Equal(words(a), words(b))
}
