package generate

import (
	"hash/fnv"
	"strings"
)

// lights are the plain, real light sources a phone clip is filmed in. One is
// chosen per video so every shot and every part share it: light that changes
// between cuts is the most common giveaway of AI video.
var lights = []string{
	"soft daylight from a window on the left",
	"soft daylight from a window on the right",
	"flat overcast daylight from outside",
	"warm ceiling lights in the room",
	"late-afternoon sun from behind the camera",
}

// sharedLook is the line every shot of one video carries, word for word: who
// and where (the video's look, or the first shot when it has none) and one
// named light, picked from the same text so the parts of a long video agree.
func sharedLook(req Request) string {
	light := lightFor(req)
	if light == "" {
		return ""
	}
	if req.Look == "" {
		return "Every shot of this video is lit the same way: " + light + "."
	}
	return "Every shot of this video keeps the same person, clothes and place (" + clipRunes(strings.TrimSpace(req.Look), 150) + ") and the same light: " + light + "."
}

// lightFor picks the video's one light from its look, or its first shot when
// it has none, so every part of a long video is given the same one.
func lightFor(req Request) string {
	anchor := strings.TrimSpace(req.Look)
	if anchor == "" && len(req.Scenes) > 0 {
		anchor = strings.TrimSpace(SceneText(req.Scenes[0].Prompt))
	}
	if anchor == "" {
		return ""
	}
	h := fnv.New32a()
	h.Write([]byte(anchor))
	return lights[h.Sum32()%uint32(len(lights))]
}
