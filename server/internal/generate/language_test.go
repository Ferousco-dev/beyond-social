package generate

import (
	"strings"
	"testing"
)

func TestEnglishWordsAreAskedForInEnglish(t *testing.T) {
	for _, screen := range []string{OnScreenPerson, OnScreenPlace} {
		for _, by := range []string{FilmedBySelf, FilmedByOther} {
			shot := Builder{onScreen: screen, filmedBy: by}.checkedShot("They stand by the sofa.\nSays: Next, this is the living room on a high floor.", 2000)
			if !strings.Contains(shot, "in English only, word for word: {Next, this is") {
				t.Fatalf("%s filmed by %s leaves the language to the model:\n%s", screen, by, shot)
			}
		}
	}
}

func TestWordsKeepTheLanguageTheyAreWrittenIn(t *testing.T) {
	for words, want := range map[string]string{
		"Super comfortable to relax.":       "English",
		"Here is the dining area.":          "English",
		"这里是客厅，采光很好。":                       "Chinese",
		"Voici la cuisine, très lumineuse.": "",
		"Ini ruang tamu, sangat selesa.":    "",
		"こちらがリビングです。":                       "",
	} {
		if got := languageOf(words); got != want {
			t.Errorf("%q read as %q, want %q", words, got, want)
		}
	}
	if strings.Contains(spokenIn("Voici la cuisine."), "English") {
		t.Fatal("French words were asked for in English")
	}
}
