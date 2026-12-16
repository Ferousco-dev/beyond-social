package kietools

import (
	"context"
	"strings"
	"testing"
	"unicode/utf8"
)

func choose(model string) func(context.Context) string {
	return func(context.Context) string { return model }
}

func TestKlingStaysTheLipSyncUntilAnAdminChoosesAnother(t *testing.T) {
	for _, b := range []Builder{{}, {LipSync: choose("")}, {LipSync: choose("some-new-model")}} {
		task := b.talkTask(context.Background(), "https://kie/face.jpg", "https://kie/voice.mp3", "Smile", 6)
		if task.Model != ModelTalk || task.Input["image_url"] != "https://kie/face.jpg" {
			t.Fatalf("default lip sync: %+v", task)
		}
	}
}

func TestOmniHumanGetsItsOwnFieldsAndNoWatermark(t *testing.T) {
	one := Builder{LipSync: choose(LipSyncOmniHuman)}.talkTask(context.Background(), "https://kie/face.jpg", "https://kie/voice.mp3", "Smile", 6)
	if one.Model != "omnihuman-1-5" || one.Input["image_url"] != "https://kie/face.jpg" || one.Input["output_resolution"] != "1080" {
		t.Fatalf("OmniHuman 1.5: %+v", one)
	}
	two := Builder{LipSync: choose(LipSyncOmniHuman2)}.talkTask(context.Background(), "https://kie/face.jpg", "https://kie/voice.mp3", "Smile", 6)
	urls, _ := two.Input["image_urls"].([]string)
	if two.Model != "omnihuman-2-0" || len(urls) != 1 || two.Input["enable_watermark"] != false {
		t.Fatalf("OmniHuman 2.0 takes one image in a list and never a watermark: %+v", two)
	}
	for _, task := range []map[string]any{one.Input, two.Input} {
		prompt, _ := task["prompt"].(string)
		if utf8.RuneCountInString(prompt) > omniPromptRunes || !strings.HasPrefix(prompt, "Smile") {
			t.Fatalf("the direction comes first within OmniHuman's 300 characters: %q", prompt)
		}
	}
}

func TestALineTooShortForOmniHuman2IsSyncedWithKling(t *testing.T) {
	task := Builder{LipSync: choose(LipSyncOmniHuman2)}.talkTask(context.Background(), "https://kie/face.jpg", "https://kie/voice.mp3", "", 2.5)
	if task.Model != ModelTalk {
		t.Fatalf("OmniHuman 2.0 refuses audio under 4 seconds, so Kling makes it: %s", task.Model)
	}
}

func TestTheLongDirectionIsNotSentTwiceToOmniHuman(t *testing.T) {
	prompt := omniPrompt(talkPrompt("Wave hello"))
	if strings.Contains(prompt, "Keep the person exactly as in the photo") || !strings.HasPrefix(prompt, "Wave hello") {
		t.Fatalf("the Kling look is swapped for the short one: %q", prompt)
	}
}

func TestTheNewerVoiceIsUsedOnlyWhenChosen(t *testing.T) {
	for _, b := range []Builder{{}, {VoiceModel: choose(VoiceStandard)}, {VoiceModel: choose("v9")}} {
		if task := b.speechTask(context.Background(), "Hi", DefaultVoice); task.Model != ModelSpeech {
			t.Fatalf("default voice model: %s", task.Model)
		}
	}
	task := Builder{VoiceModel: choose(VoiceV4)}.speechTask(context.Background(), "Hi [laughs]", DefaultVoice)
	if task.Model != ModelSpeechV4 || task.Input["voice"] != DefaultVoice || task.Input["text"] != "Hi [laughs]" {
		t.Fatalf("Eleven v4 takes the same voices: %+v", task)
	}
}

func TestALiveAvatarReadsItsLengthSavedOrNot(t *testing.T) {
	if secondsIn(map[string]any{"seconds": 6}, "seconds") != 6 || secondsIn(map[string]any{"seconds": 6.0}, "seconds") != 6 || secondsIn(map[string]any{}, "seconds") != 0 {
		t.Fatal("a length reads the same before and after the job is saved")
	}
}
