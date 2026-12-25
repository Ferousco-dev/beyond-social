package generate

import "strings"

// A checked clip is one the person read before paying for it: the picture, the
// words and what happens. It is asked for exactly as they read it. No model
// rewrites it, no light is named, and nothing is drawn: the light, the room
// and the face are the ones in their photo.

const (
	checkedPersonTail = "Phone footage, natural movement, in the light of the picture."
	checkedPlaceTail  = "The camera moves as described, smoothly, in the light of the picture. No person comes into view."
	// checkedPersonFraming replaces the fixed distance: the photo sets how the
	// clip opens, and only a move the person read changes it.
	checkedPersonFraming = "Framing: opens as in Picture 1. It changes only when the shot says the camera moves."
)

// checkedShot is one shot of a checked clip: what happens, then who says the
// words and whether they are seen saying them.
func (b Builder) checkedShot(brief string, maxRunes int) string {
	said := strings.TrimSpace(spokenLines(brief))
	seen := strings.Join(strings.Fields(SceneText(brief)), " ")
	tail := checkedPersonTail
	if b.onScreen == OnScreenPlace {
		tail = checkedPlaceTail
	}
	if len(said) > len("says:") {
		words := strings.TrimSpace(said[len("says:"):])
		if b.onScreen == OnScreenPlace {
			tail += "\nHeard over the picture, from someone who is never seen, word for word: " + words
		} else {
			tail += "\nThe person says to the camera, word for word: " + words
		}
	}
	if len(b.avoid) > 0 {
		tail += "\nThe last clip had these faults, so avoid them: " + strings.Join(b.avoid, "; ")
	}
	return strings.TrimSpace(clip(seen, max(0, maxRunes-len([]rune(tail))-1)) + "\n" + tail)
}

// checkedPicture is the one saved picture a checked clip shows.
func checkedPicture(req Request) string {
	if req.OnScreen == OnScreenPlace || req.ImageMediaID != "" {
		return req.ImageMediaID
	}
	return req.PersonMediaID
}
