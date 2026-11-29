// Package scenes is the planning brain behind a short video: it takes the
// shot list our AI wrote and makes it sound before anything is generated.
//
// A model asked for "scenes" happily writes six shots for a five-second clip,
// opens on a slow establishing shot, forgets the call to action, or gives
// timings that do not add up. Each of those wastes a paid render. Fit repairs
// them deterministically, so the plan that reaches the video model always has
// the right number of shots for its length, a short hook first, the call to
// action last, and seconds that add up exactly.
package scenes

import "strings"

// Beats are what a shot does for the viewer, in the order a short ad usually runs.
const (
	BeatHook    = "hook"
	BeatProblem = "problem"
	BeatProduct = "product"
	BeatProof   = "proof"
	BeatOffer   = "offer"
	BeatCTA     = "cta"
)

// Beats lists every beat the planner understands.
var Beats = []string{BeatHook, BeatProblem, BeatProduct, BeatProof, BeatOffer, BeatCTA}

// Framings are how close the camera is.
var Framings = []string{"wide", "medium", "close-up", "detail"}

// Shot is one cut of the video.
type Shot struct {
	Seconds int    `json:"seconds"`
	Beat    string `json:"beat"`
	Framing string `json:"framing"`
	// Action is what is seen: one subject doing one thing.
	Action string `json:"action"`
	// Says is the words spoken during this shot, exactly; empty when silent.
	Says string `json:"says"`
}

// Plan is a whole short video.
type Plan struct {
	// Continuity is what stays the same in every shot: the person, what they
	// wear, the place and the light. It is repeated into every shot so the
	// model does not change the person or room between cuts.
	Continuity string `json:"continuity"`
	Shots      []Shot `json:"shots"`
}

const (
	// MinShotSeconds keeps a cut long enough to read on a phone.
	MinShotSeconds = 2
	// MaxShotSeconds is the video model's longest single shot.
	MaxShotSeconds = 12
	// MaxHookSeconds keeps the opening short: viewers decide in the first seconds.
	MaxHookSeconds = 3
	// MaxShots is the most cuts the model takes in one clip.
	MaxShots = 6
)

// MaxShotsFor is how many cuts a clip of this length can carry and still let
// each one read: about one every three to four seconds.
func MaxShotsFor(total int) int {
	switch {
	case total <= 5:
		return 1
	case total <= 8:
		return 2
	case total <= 10:
		return 3
	default:
		return min(MaxShots, max(1, total/4))
	}
}

// Fit returns a plan that fits total seconds: empty shots dropped, no more
// cuts than the length can carry (keeping the opening and the close), the
// first shot a hook of at most three seconds, the last the call to action
// when there is one, and seconds that add up to total exactly.
func Fit(plan Plan, total int, hasCTA bool) Plan {
	shots := make([]Shot, 0, len(plan.Shots))
	for _, s := range plan.Shots {
		s.Action = strings.TrimSpace(s.Action)
		s.Says = strings.TrimSpace(s.Says)
		if s.Action == "" {
			continue
		}
		s.Beat = known(s.Beat, Beats, BeatProduct)
		s.Framing = known(s.Framing, Framings, "medium")
		shots = append(shots, s)
	}
	out := Plan{Continuity: strings.TrimSpace(plan.Continuity)}
	if len(shots) == 0 || total <= 0 {
		return out
	}

	limit := MaxShotsFor(total)
	if len(shots) > limit {
		kept := append([]Shot{}, shots[:limit-1]...)
		shots = append(kept, shots[len(shots)-1])
		if limit == 1 {
			shots = shots[:1]
		}
	}

	shots[0].Beat = BeatHook
	if hasCTA && len(shots) > 1 {
		shots[len(shots)-1].Beat = BeatCTA
	}
	out.Shots = shots
	fitSeconds(out.Shots, total)
	return out
}

// fitSeconds changes the shots' seconds in place so they add up to total,
// each within its bounds, keeping the proportions the AI chose where it can.
func fitSeconds(shots []Shot, total int) {
	if len(shots) == 1 {
		shots[0].Seconds = total
		return
	}
	for i := range shots {
		if shots[i].Seconds <= 0 {
			shots[i].Seconds = total / len(shots)
		}
		shots[i].Seconds = clamp(shots[i].Seconds, MinShotSeconds, ceiling(shots, i))
	}
	for sum := totalOf(shots); sum != total; sum = totalOf(shots) {
		moved := false
		for i := len(shots) - 1; i >= 0 && sum != total; i-- {
			switch {
			case sum < total && shots[i].Seconds < ceiling(shots, i):
				shots[i].Seconds++
				sum++
				moved = true
			case sum > total && shots[i].Seconds > MinShotSeconds:
				shots[i].Seconds--
				sum--
				moved = true
			}
		}
		if !moved {
			return
		}
	}
}

// ceiling is the longest shot i may run: the hook is kept short unless it is the only shot.
func ceiling(shots []Shot, i int) int {
	if i == 0 && shots[0].Beat == BeatHook && len(shots) > 1 {
		return MaxHookSeconds
	}
	return MaxShotSeconds
}

func totalOf(shots []Shot) int {
	sum := 0
	for _, s := range shots {
		sum += s.Seconds
	}
	return sum
}

func clamp(v, low, high int) int { return max(low, min(v, high)) }

func known(value string, allowed []string, fallback string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	for _, a := range allowed {
		if value == a {
			return a
		}
	}
	return fallback
}

// Lines writes the plan as the scene lines the form shows, one per shot.
func Lines(plan Plan) string {
	lines := make([]string, len(plan.Shots))
	for i, s := range plan.Shots {
		lines[i] = s.Action
	}
	return strings.Join(lines, "\n")
}

// Spoken joins what every shot says, in order: the video's dialogue.
func Spoken(plan Plan) string {
	var said []string
	for _, s := range plan.Shots {
		if s.Says != "" {
			said = append(said, s.Says)
		}
	}
	return strings.Join(said, " ")
}
