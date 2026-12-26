package generate

import "strings"

// A checked clip is one the person read before paying for it: the picture, the
// words and what happens. It is asked for exactly as they read it. No model
// rewrites it, no light is named, and nothing is drawn: the light, the room
// and the face are the ones in their photo.

const (
	checkedPersonTail = "They really move as described while they talk, relaxed and alive, and never stand frozen. While they speak they are close enough to see their lips clearly and their face stays towards the camera. Their lips shape every word as it is heard, and their mouth rests closed before the first word and after the last. Phone footage in the light of the picture."
	checkedPlaceTail  = "The camera moves as described, smoothly, in the light of the picture, and stays inside what the picture already shows. Nothing new comes into view and nothing in the room changes or moves. No person comes into view."
	// checkedPersonFraming replaces the fixed distance: the photo says who the
	// person is, and the shot, which follows the reference video, says how they
	// are filmed.
	checkedPersonFraming = "Framing: how the clip opens, how close the camera is and how it moves come from the shot, never from the pose or crop of Image 1. If the shot does not say, show the person from the waist up at eye level."
	// A photo of the place says how the place looks. It is never the frame a
	// clip opens on: a clip that starts as the still photo and then moves
	// reads as a slideshow, not as footage.
	placeLookOne  = "Image %d is real: a photo of the place, taken earlier. It says what the place looks like: the walls, floor, windows, furniture, objects and light stay exactly as they are, with nothing added or removed. It is a guide to the place, never the first frame of the clip."
	placeLookMany = "Images %d to %d are real: photos of the place, taken earlier. They say what the place looks like: the walls, floor, windows, furniture, objects and light stay exactly as they are, with nothing added or removed. They are a guide to the place, never the first frame of the clip."
	// personInPlace is new footage of the person in that room, from where
	// someone holding a phone would stand and not from where the photo was taken.
	personInPlace = "This is new footage of the person, filmed inside the place in Image 2: at their true size beside its furniture, feet on its floor, lit by its light. The clip opens the way the shot says, from where someone holding a phone would stand today, never on the exact view of an image. Only the person comes from Image 1, never its background."
	// placeOpening keeps a room with nobody in it inside what its photo shows,
	// without starting on the photo as it was taken.
	placeOpening = "The clip opens already moving, closer in on one part of the place, never on the whole photo as it was taken."

	realOnly = "Real footage only: no subtitles, written words, logos or watermarks, and nobody and nothing that is not in the images or the shot."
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
			tail += "\nHeard over the picture, from someone who is never seen, word for word: " + quoted(words)
		} else {
			tail += "\nThe person says to the camera, word for word: " + quoted(words)
		}
	}
	return strings.TrimSpace(clip(seen, max(0, maxRunes-len([]rune(tail))-1)) + "\n" + tail)
}

// quoted puts spoken words in double quotes, which Seedance reads as dialogue.
func quoted(words string) string {
	return `"` + strings.ReplaceAll(strings.Trim(words, `"`), `"`, "'") + `"`
}

// checkedPicture is the one saved picture a checked clip opens on, for a model
// that takes a single picture. A person filmed in a room opens on their own
// photo: from the room alone the model would invent a stranger.
func checkedPicture(req Request) string {
	if req.OnScreen == OnScreenPlace {
		return req.ImageMediaID
	}
	return req.PersonMediaID
}
