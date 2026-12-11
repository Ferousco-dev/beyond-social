package kietools

import "strings"

// Talk is a picture and a voice recording that become one talking video.
type Talk struct {
	Image, Audio source
	// Look, with no Image, is drawn as one face photo shared by every talking
	// part of a long video, in the shape of AspectRatio.
	Look, AspectRatio string
	Prompt            string
	// Seconds is how long the voice runs. It is what the video is charged for.
	Seconds int
}

func ParseTalk(args map[string]any) (Talk, error) {
	if err := checkArgs(args, "image_media_id", "image_url", "look", "aspect_ratio", "audio_media_id", "audio_url", "prompt", "seconds"); err != nil {
		return Talk{}, err
	}
	var t Talk
	var err error
	if t.Image, err = readSource(args, "image_media_id", "image_url"); err != nil {
		return Talk{}, err
	}
	if t.Look, err = text(args, "look", MaxLookRunes, false); err != nil {
		return Talk{}, err
	}
	if t.AspectRatio, err = text(args, "aspect_ratio", 8, false); err != nil {
		return Talk{}, err
	}
	switch {
	case t.Image.empty() && t.Look == "":
		return Talk{}, invalid("a picture is required")
	case t.Image.empty() && !faceRatios[t.AspectRatio]:
		return Talk{}, invalid("aspect_ratio must be 9:16, 16:9 or 1:1")
	}
	if t.Audio, err = readSource(args, "audio_media_id", "audio_url"); err != nil || t.Audio.empty() {
		return Talk{}, invalid("a voice recording is required")
	}
	if t.Prompt, err = text(args, "prompt", MaxPromptRunes, true); err != nil {
		return Talk{}, err
	}
	n, ok := args["seconds"].(float64)
	if !ok || n != float64(int(n)) || int(n) < MinTalkSeconds || int(n) > MaxTalkSeconds {
		return Talk{}, invalid("seconds must be a whole number from %d to %d", MinTalkSeconds, MaxTalkSeconds)
	}
	t.Seconds = int(n)
	return t, nil
}

// MaxLookRunes is the longest look a face photo is drawn from.
const MaxLookRunes = 300

var faceRatios = map[string]bool{"9:16": true, "16:9": true, "1:1": true}

// Speech is text read aloud in one of KIE's ready-made voices.
type Speech struct {
	Text  string
	Voice string
}

func ParseSpeech(args map[string]any) (Speech, error) {
	if err := checkArgs(args, "text", "voice"); err != nil {
		return Speech{}, err
	}
	var s Speech
	var err error
	if s.Text, err = text(args, "text", MaxSpeechRunes, true); err != nil {
		return Speech{}, err
	}
	if s.Voice, err = text(args, "voice", 40, false); err != nil || strings.ContainsAny(s.Voice, " /\\") {
		return Speech{}, invalid("voice is not valid")
	}
	return s, nil
}
