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

import (
	"strings"
	"unicode"
)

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
	// MaxShotSeconds is the longest a cut runs. Real short video cuts every
	// two to five seconds; a longer take is where the picture drifts.
	MaxShotSeconds = 5
	// ModelShotSeconds is the video model's own limit for one shot. A plan
	// with too few cuts for its length stretches up to it, so it still adds up.
	ModelShotSeconds = 12
	// MaxHookSeconds keeps the opening short: viewers decide in the first seconds.
	MaxHookSeconds = 3
	// MaxShots is the most cuts the model takes in one clip.
	MaxShots = 5
	// wordsPerSecond is how fast a person speaks on camera, with a little room.
	wordsPerSecond  = 2.5
	extraWordsAllow = 2
	// toCameraWordsPerSecond is slower: a video model that makes the person
	// say the words keeps the lips on them only at an easy pace.
	toCameraWordsPerSecond = 2
)

// MaxShotsFor is how many cuts a clip of this length carries: enough that the
// opening stays at most three seconds and every other cut at most five.
func MaxShotsFor(total int) int {
	switch {
	case total <= 5:
		return 1
	case total <= 8:
		return 2
	case total <= 13:
		return 3
	default:
		return 4
	}
}

// CountWords is how many words long a text is to say. Chinese has no spaces, so
// its characters are counted: about two are said in the time of one word.
func CountWords(text string) int {
	characters := 0
	spaced := strings.Map(func(r rune) rune {
		if unicode.In(r, unicode.Han, unicode.Hiragana, unicode.Katakana) {
			characters++
			return ' '
		}
		if unicode.IsPunct(r) && r > unicode.MaxASCII && r != '’' {
			return ' '
		}
		return r
	}, text)
	return len(strings.Fields(spaced)) + (characters+1)/2
}

// MaxWords is the most words that can be said in this many seconds.
func MaxWords(seconds int) int {
	return int(float64(seconds)*wordsPerSecond) + extraWordsAllow
}

// MaxToCameraWords is the most words a person can say to the camera in this
// many seconds and keep their lips on the words.
func MaxToCameraWords(seconds int) int {
	return seconds*toCameraWordsPerSecond + extraWordsAllow
}

// Cuts fits the shots of one part of a long video into its seconds: two to
// five cuts of two to five seconds each, adding up exactly. Nil means the part
// is filmed as one take, because fewer than two shots were usable or they
// cannot fill its length.
func Cuts(shots []Shot, total int) []Shot {
	kept := make([]Shot, 0, len(shots))
	for _, s := range shots {
		s.Action = strings.TrimSpace(s.Action)
		if s.Action != "" {
			kept = append(kept, s)
		}
	}
	limit := min(MaxShots, total/MinShotSeconds)
	if len(kept) > limit && limit >= 2 {
		kept = append(kept[:limit-1:limit-1], kept[len(kept)-1])
	}
	if len(kept) < 2 || len(kept) > limit || len(kept)*MaxShotSeconds < total {
		return nil
	}
	for i := range kept {
		if kept[i].Seconds <= 0 {
			kept[i].Seconds = total / len(kept)
		}
		kept[i].Seconds = clamp(kept[i].Seconds, MinShotSeconds, MaxShotSeconds)
	}
	spread(kept, total, func(int) int { return MaxShotSeconds })
	return kept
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
	longest := MaxShotSeconds
	if MaxHookSeconds+(len(shots)-1)*MaxShotSeconds < total {
		longest = ModelShotSeconds
	}
	ceiling := func(i int) int {
		if i == 0 && shots[0].Beat == BeatHook {
			return MaxHookSeconds
		}
		return longest
	}
	for i := range shots {
		if shots[i].Seconds <= 0 {
			shots[i].Seconds = total / len(shots)
		}
		shots[i].Seconds = clamp(shots[i].Seconds, MinShotSeconds, ceiling(i))
	}
	spread(shots, total, ceiling)
}

// spread adds or takes a second at a time, from the last shot back, until the
// shots add up to total or none can move.
func spread(shots []Shot, total int, ceiling func(int) int) {
	for sum := totalOf(shots); sum != total; sum = totalOf(shots) {
		moved := false
		for i := len(shots) - 1; i >= 0 && sum != total; i-- {
			switch {
			case sum < total && shots[i].Seconds < ceiling(i):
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
