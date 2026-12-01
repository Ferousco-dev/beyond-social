package autofill

import (
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
)

// Clean keeps every answer inside what the form can show: unknown options fall
// back to the form's defaults, text is cut to its limits, and an asset id is
// kept only when it is the person's own, of the right kind, and usable.
func Clean(b Brief, assets []assetlib.Asset) Brief {
	pick := func(value string, allowed []string, fallback string) string {
		if slices.Contains(allowed, value) {
			return value
		}
		return fallback
	}
	b.Title = clip(b.Title, 80)
	b.Objective = clip(b.Objective, 200)
	b.Purpose = pick(b.Purpose, Purposes, "promotion")
	b.Product = clip(b.Product, 120)
	b.Language = clip(b.Language, 40)
	if b.Language == "" {
		b.Language = "English"
	}
	b.Platform = pick(b.Platform, Platforms, "TikTok")
	if !slices.Contains(Lengths, b.Seconds) {
		b.Seconds = nearest(b.Seconds)
	}
	// A length too short for its own words would rush them, so it is raised to
	// the shortest one that fits. A longer choice stands: scenes can run silent.
	// The call to action is said out loud too, as the form counts it.
	if need := shortestFitting(len(strings.Fields(b.Dialogue)) + len(strings.Fields(b.CTA))); need > b.Seconds {
		b.Seconds = need
	}
	b.VisualStyle = pick(b.VisualStyle, Styles, "")
	b.Environment = pick(b.Environment, Environments, "")
	b.ContentKind = pick(b.ContentKind, ContentKinds, "Mixed")
	b.Tone = pick(b.Tone, Tones, "Natural")
	b.SpeakerMode = pick(b.SpeakerMode, SpeakerModes, "single")
	b.Hook, b.Scenes, b.Dialogue = clip(b.Hook, 300), clip(b.Scenes, 2000), clip(b.Dialogue, 2000)
	b.CTA = clip(b.CTA, 120)
	b.Audience.Gender = pick(b.Audience.Gender, Genders, "any")
	ages := make([]string, 0, len(b.Audience.Ages))
	for _, age := range b.Audience.Ages {
		if slices.Contains(Ages, age) && !slices.Contains(ages, age) {
			ages = append(ages, age)
		}
	}
	b.Audience.Ages = ages
	interests := make([]string, 0, 8)
	for _, interest := range b.Audience.Interests {
		if interest = clip(interest, 40); interest != "" && len(interests) < 8 {
			interests = append(interests, interest)
		}
	}
	b.Audience.Interests = interests

	owned := func(id string, kind assetlib.Kind) string {
		for _, a := range assets {
			if a.ID == id && a.Kind == kind && (!kind.NeedsConsent() || a.ConsentAt != nil) {
				return id
			}
		}
		return ""
	}
	b.FaceAssetID = owned(b.FaceAssetID, assetlib.KindFace)
	// A saved recording says its own fixed words, not the dialogue written here,
	// so one is never chosen for the person: they pick it themselves if they want it.
	b.VoiceAssetID = ""
	b.ProductAssetID = owned(b.ProductAssetID, assetlib.KindProduct)
	b.EnvironmentAssetID = owned(b.EnvironmentAssetID, assetlib.KindEnvironment)
	return b
}

// WordsPerSecond is the natural speaking pace the form uses.
const WordsPerSecond = 2.5

// shortestFitting is the shortest offered length that holds the words at a
// natural pace, or the longest length when nothing does.
func shortestFitting(words int) int {
	for _, l := range Lengths {
		if words <= int(float64(l)*WordsPerSecond) {
			return l
		}
	}
	return Lengths[len(Lengths)-1]
}

func nearest(seconds int) int {
	best := Lengths[0]
	for _, l := range Lengths {
		if abs(l-seconds) < abs(best-seconds) {
			best = l
		}
	}
	return best
}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}

func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return strings.TrimSpace(string([]rune(s)[:n]))
}
