package kietools

import (
	"context"
	"testing"
)

func TestWordsAreCleanedIntoWhatAPersonWouldSay(t *testing.T) {
	cases := map[string]string{
		"  Hi,   I'm Ada.  ":                      "Hi, I'm Ada.",
		"Fresh bread & coffee":                    "Fresh bread and coffee.",
		"This is AMAZING. Made in the USA!!!":     "This is amazing. Made in the USA!",
		"Soft — warm — ready":                     "Soft, warm, ready.",
		"Open daily - come by":                    "Open daily, come by.",
		"Our best-selling loaf":                   "Our best-selling loaf.",
		"New in store 🥖 #bakery see https://x.co": "New in store bakery see.",
		"First line\nSecond line?":                "First line. Second line?",
		"**Try it** today":                        "Try it today.",
		"Wait... really?":                         "Wait... really?",
		"":                                        "",
	}
	for in, want := range cases {
		if got := SpokenText(in, false); got != want {
			t.Errorf("SpokenText(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestDeliveryTagsAreSpokenOnlyByTheModelThatActsThem(t *testing.T) {
	if got := SpokenText("Oh [sighs] fine. [laughs]", false); got != "Oh fine." {
		t.Fatalf("the standard voice would read the tags aloud, got %q", got)
	}
	if got := SpokenText("Oh [sighs] fine.", true); got != "Oh [sighs] fine." {
		t.Fatalf("the newer voice acts the tags, got %q", got)
	}
}

func TestTheVoiceIsAskedToSpeakLikeAPersonNotAnAnnouncer(t *testing.T) {
	standard := Builder{}.speechTask(context.Background(), "Fresh bread & coffee", DefaultVoice)
	if standard.Input["text"] != "Fresh bread and coffee." {
		t.Fatalf("the words were not cleaned: %v", standard.Input["text"])
	}
	stability, _ := standard.Input["stability"].(float64)
	style, _ := standard.Input["style"].(float64)
	if stability <= 0 || stability >= 0.5 || style <= 0 || style > 0.5 {
		t.Fatalf("a flat default delivery: stability %v, style %v", standard.Input["stability"], standard.Input["style"])
	}
	newer := Builder{VoiceModel: choose(VoiceV4)}.speechTask(context.Background(), "Hi", DefaultVoice)
	if _, has := newer.Input["style"]; has {
		t.Fatal("Eleven v4 refuses fields it does not list; style is not one of them")
	}
	if s, _ := newer.Input["stability"].(float64); s <= 0 || s >= 0.5 {
		t.Fatalf("a flat default delivery on the newer voice: %v", newer.Input["stability"])
	}
}
