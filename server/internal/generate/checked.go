package generate

import "strings"

// A checked clip is one the person read before paying for it: the picture, the
// words and what happens. It is asked for exactly as they read it. No model
// rewrites it, no light is named, and nothing is drawn: the light, the room
// and the face are the ones in their photo.

// The wording follows the model's own guide: files are named @Image 1 and
// @Audio 1, spoken words sit in braces, sounds in angle brackets, and the few
// things to leave out come once, at the end. It says what to show in plain
// sentences. A long list of "never" made stiff clips with a silent room.
const (
	checkedPersonTail  = "They talk as if to a friend: natural blinks, small movements, a slight smile that comes late, face to the camera, mouth closed before the first word and after the last."
	checkedPlaceCamera = "The camera moves as described, handheld and steady."
	// placeIsReal and realFootage hold whatever the person writes for the
	// camera: a home is shown as it is, and skin is never smoothed.
	placeIsReal = "The camera stays inside what the picture already shows. The place stays as it is, in its own light, with nobody in view."
	realFootage = "Ordinary phone footage, natural unretouched skin, matte with pores."
	// checkedPersonFraming replaces the fixed distance: the photo says who the
	// person is, and the shot, which follows the reference video, says how they
	// are filmed. Chest up is close enough for lips to be read.
	checkedPersonFraming = "Handheld phone, slight natural sway. The shot, not the pose or crop of @Image 1, sets the framing; if it does not, show them from the chest up at eye level."
	// A selfie stays a selfie: without this line a clip could open filmed from
	// across the room and end in the person's own hand.
	filmedBySelfFraming = "Handheld phone at eye level, from the chest up, slight natural sway."
	// A clip filmed by someone else keeps its distance for the whole clip. The
	// close wording above pulled the camera in to a selfie the moment the
	// person spoke, so this one has its own framing and its own way of talking.
	filmedByOtherFraming = "Three metres away, their whole body in view, and the camera keeps that distance."
	filmedByOtherTail    = "They talk to the person filming: natural blinks, small movements, a slight smile that comes late, mouth closed before the first word and after the last."
	// A clip that copies a video filmed by someone else kept coming back as a
	// selfie, because nothing said who held the phone.
	filmedLikeFraming = "The shot sets how far away the camera is, its angle and how it moves, and that stays true for the whole clip; if it does not say, show them from the waist up, about two metres away."
	// Who holds the phone is said by us alone, on every clip, and is never part
	// of the camera words a person can change. When it was, a changed selfie
	// switched to a friend filming told the model both.
	selfHolds  = "They hold the phone themselves at arm's length to the end, in one continuous take with no cut."
	otherHolds = "Someone else holds the phone, in one continuous take with no cut. The person's hands are free, never reaching forward."
	// A photo of the place says how the place looks. It is never the frame a
	// clip opens on: a clip that starts as the still photo and then moves
	// reads as a slideshow, not as footage.
	placeLookOne  = "Use the place in @Image %d as the location, with nothing added or removed. It is a guide to the place, never the first frame of the clip."
	placeLookMany = "Use the place in @Image %d to @Image %d as the location, with nothing added or removed. They are a guide to the place, never the first frame of the clip."
	// personLook says who is on camera.
	personLook = "Use the person in @Image 1 as the speaker: the same face, hair and build."
	// personInPlace is new footage of the person in that room, from where
	// someone holding a phone would stand and not from where the photo was taken.
	// Each picture has one job: the photo of them says who they are, and the
	// room lights them. A face that keeps the light of its selfie looks pasted
	// into the room and shiny.
	personInPlace = "This is new footage of them inside the place in @Image 2, at their true size, filmed where someone holding a phone would stand today, not from where the photo was taken. Only their looks come from @Image 1; the place lights them."
	// personGuide keeps the person's photo a guide to who they are. A clip
	// that starts as their photo and then moves reads as a selfie brought to
	// life, not as footage of them.
	personGuide = "@Image 1 is a guide to who they are, never the first frame of the clip."
	// personAlone is a person filmed with no photo of a place: new footage,
	// not their photo set moving.
	personAlone = "This is new footage of them, not their photo brought to life: another pose, the camera somewhere else, in a place like the one behind them in @Image 1."
	// placeOpening keeps a room with nobody in it inside what its photo shows,
	// without starting on the photo as it was taken.
	placeOpening = "The clip opens already moving, close on one part of the place, not on the whole photo."
	// roomSound gives the clip the quiet sound of the place it shows, a home,
	// a shop or an office. Without a sound
	// line the room comes back dead silent, which gives the clip away.
	roomSound = "<quiet natural sound of this place, soft movement>"

	realOnly = "Subtitle-free, no written words, logos, watermarks or background music, and nothing that is not in the images or the shot."
)

// MaxWayRunes is how long a person's own camera or manner words may run.
const MaxWayRunes = 400

// OwnWords is what a person typed for the camera or the way someone talks,
// made safe to sit in a prompt: one line, with none of the marks the model
// reads as a file, as words to say or as a sound.
func OwnWords(typed string) string {
	return strings.Join(strings.Fields(strings.NewReplacer("@", "", "{", "", "}", "", "<", "", ">", "").Replace(typed)), " ")
}

// cameraOf is how a checked clip is filmed: the person's own words when they
// wrote some, or ours.
func cameraOf(req Request) string {
	switch {
	case req.Camera != "":
		return OwnWords(req.Camera)
	case req.OnScreen == OnScreenPlace:
		return checkedPlaceCamera
	case req.FilmedBy == FilmedBySelf:
		return filmedBySelfFraming
	case req.FilmedBy == FilmedByOther:
		return filmedByOtherFraming
	case req.FilmedBy == FilmedByReference:
		return filmedLikeFraming
	}
	return checkedPersonFraming
}

// framingOf is what a clip of someone is told about its camera. An angle of
// the person's own changes where the phone is, never who holds it: a selfie
// asked for from above once lost the line that made it a selfie.
func framingOf(req Request) string {
	camera := cameraOf(req)
	switch req.FilmedBy {
	case FilmedBySelf:
		return selfHolds + " " + camera
	case FilmedByOther, FilmedByReference:
		return otherHolds + " " + camera
	}
	return camera
}

// sentence ends typed words with a full stop, so what follows starts afresh.
func sentence(words string) string {
	if words == "" || strings.ContainsAny(words[len(words)-1:], ".!?") || strings.HasSuffix(words, "。") {
		return words
	}
	return words + "."
}

// mannerOf is how someone seen in a checked clip talks, or "" for a place.
func mannerOf(req Request) string {
	switch {
	case req.OnScreen != OnScreenPerson:
		return ""
	case req.Manner != "":
		return OwnWords(req.Manner)
	case req.FilmedBy == FilmedByOther:
		return filmedByOtherTail
	}
	return checkedPersonTail
}

// wayOf ends each shot of a checked clip: how the person talks, or how the
// place is filmed, then what stays true either way.
func wayOf(req Request) string {
	if req.OnScreen == OnScreenPlace {
		return sentence(cameraOf(req)) + " " + placeIsReal
	}
	return strings.TrimSpace(sentence(mannerOf(req)) + " " + realFootage)
}

// checkedShot is one shot of a checked clip: what happens, then who says the
// words and whether they are seen saying them.
func (b Builder) checkedShot(brief string, maxRunes int) string {
	said := strings.TrimSpace(spokenLines(brief))
	seen := strings.Join(strings.Fields(SceneText(brief)), " ")
	spoken := func(words string) string { return spokenIn(words, b.language) }
	tail, saidTo := b.way, "They say to the camera, "
	if b.filmedBy == FilmedByOther {
		saidTo = "They say to the person filming, "
	}
	if len(said) > len("says:") {
		words := strings.TrimSpace(said[len("says:"):])
		if b.onScreen == OnScreenPlace {
			tail += "\nHeard over the picture, from someone out of view, " + spoken(words) + " word for word: " + quoted(words)
		} else {
			tail += "\n" + saidTo + spoken(words) + " word for word: " + quoted(words)
		}
	}
	return strings.TrimSpace(clip(seen, max(0, maxRunes-len([]rune(tail))-1)) + "\n" + tail)
}

// quoted puts spoken words in braces, which the model's own guide reads as
// dialogue to be said and lip-synced.
func quoted(words string) string {
	return "{" + strings.NewReplacer("{", "", "}", "").Replace(strings.Trim(words, `"`)) + "}"
}

// checkedPicture is the one saved picture a checked clip opens on, for a model
// that takes a single picture. A person filmed in a room opens on their own
// photo: from the room alone the model would invent a stranger. It is the last
// resort, for a clip too short for Seedance: choose sends every other checked
// clip to a model that follows the photos without opening on them.
func checkedPicture(req Request) string {
	if req.OnScreen == OnScreenPlace {
		return req.ImageMediaID
	}
	return req.PersonMediaID
}
