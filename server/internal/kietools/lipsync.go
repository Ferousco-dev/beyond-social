package kietools

import (
	"context"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// Lip-sync models an admin can choose between, so the paid comparison the
// client asked for can be run and the winner switched on without a release.
const (
	LipSyncKling      = ""
	LipSyncOmniHuman  = "omnihuman-1-5"
	LipSyncOmniHuman2 = "omnihuman-2-0"
)

// LipSyncs are the choices, in the order an admin sees them.
var LipSyncs = []string{LipSyncKling, LipSyncOmniHuman, LipSyncOmniHuman2}

// Voice models.
const (
	VoiceStandard = ""
	VoiceV4       = "v4"
	ModelSpeechV4 = "elevenlabs/text-to-speech-v4"
)

// minOmniHuman2Seconds is the shortest recording OmniHuman 2.0 takes. A
// shorter line is lip-synced with Kling instead of failing.
const minOmniHuman2Seconds = 4

// omniPromptRunes is OmniHuman's prompt limit.
const omniPromptRunes = 300

// omniLook is realLook cut to fit OmniHuman's short prompt.
const omniLook = "Natural, restrained delivery like a real phone clip: small head movements, irregular blinks, mouth moving only as the words need. Same face, skin, clothes and background as the photo. No exaggerated expressions."

// ValidLipSync says whether a choice is known.
func ValidLipSync(choice string) bool {
	for _, known := range LipSyncs {
		if known == choice {
			return true
		}
	}
	return false
}

// lipSync reads the admin's choice, Kling when none is set or it is unknown.
func (b Builder) lipSync(ctx context.Context) string {
	if b.LipSync == nil {
		return LipSyncKling
	}
	if choice := b.LipSync(ctx); ValidLipSync(choice) {
		return choice
	}
	return LipSyncKling
}

// secondsIn reads a length stored in a job's input, which is a whole number
// when the job is made and a float after it has been saved.
func secondsIn(input map[string]any, key string) float64 {
	switch v := input[key].(type) {
	case float64:
		return v
	case int:
		return float64(v)
	}
	return 0
}

// talkTask is the task that makes a face say a recording, on the chosen model.
// seconds is how long the recording plays, 0 when unknown.
func (b Builder) talkTask(ctx context.Context, image, audio, direction string, seconds float64) transform.Prepared {
	switch b.lipSync(ctx) {
	case LipSyncOmniHuman:
		return transform.Prepared{Model: LipSyncOmniHuman, Input: map[string]any{
			"image_url": image, "audio_url": audio, "prompt": omniPrompt(direction), "output_resolution": "1080",
		}}
	case LipSyncOmniHuman2:
		if seconds >= minOmniHuman2Seconds {
			return transform.Prepared{Model: LipSyncOmniHuman2, Input: map[string]any{
				"image_urls": []string{image}, "audio_url": audio, "prompt": omniPrompt(direction), "enable_watermark": false,
			}}
		}
	}
	return transform.Prepared{Model: ModelTalk, Input: map[string]any{"image_url": image, "audio_url": audio, "prompt": talkPrompt(direction)}}
}

// omniPrompt puts the person's direction first and fills what room is left
// with the look of real footage.
func omniPrompt(direction string) string {
	direction = strings.TrimSpace(strings.Replace(direction, realLook, "", 1))
	text := omniLook
	if direction != "" {
		text = direction + " " + omniLook
	}
	runes := []rune(text)
	if len(runes) > omniPromptRunes {
		runes = runes[:omniPromptRunes]
	}
	return strings.TrimSpace(string(runes))
}

// speechTask speaks text on the chosen voice model, cleaned into spoken words
// and with a delivery that moves like a person's. Eleven v4 takes the same
// voice ids and reads tags such as [sighs] or [laughs] as delivery; it refuses
// any field it does not list, so it is sent only the ones it does.
func (b Builder) speechTask(ctx context.Context, text, voice string) transform.Prepared {
	if b.VoiceModel != nil && b.VoiceModel(ctx) == VoiceV4 {
		return transform.Prepared{Model: ModelSpeechV4, Input: map[string]any{
			"text": SpokenText(text, true), "voice": voice, "stability": voiceStability, "similarity_boost": voiceSimilarity,
		}}
	}
	return transform.Prepared{Model: ModelSpeech, Input: map[string]any{
		"text": SpokenText(text, false), "voice": voice, "stability": voiceStability, "similarity_boost": voiceSimilarity, "style": voiceStyle,
	}}
}
