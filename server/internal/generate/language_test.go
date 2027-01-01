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
		"Voici la cuisine, très lumineuse.": "French",
		"Three big bedrooms.":               "English",
		"Aquí está la cocina, y es grande.": "Spanish",
		"Это кухня.":                        "",
		"Ini ruang tamu, sangat selesa.":    "Indonesian or Malay",
		"こちらがリビングです。":                       "",
	} {
		if got := languageOf(words); got != want {
			t.Errorf("%q read as %q, want %q", words, got, want)
		}
	}
	if strings.Contains(spokenIn("Voici la cuisine.", "English"), "English") {
		t.Fatal("French words were asked for in English")
	}
}

func TestThePickedLanguageIsTheOneSpoken(t *testing.T) {
	for _, c := range []struct{ words, picked, want string }{
		{"Cocina amplia, mucha luz natural.", "Spanish", "in Spanish only,"},
		{"Lokasi strategis, harga terbaik.", "Indonesian", "in Indonesian only,"},
		{"Three big bedrooms.", "English", "in English only,"},
		{"Three big bedrooms.", "", "in English only,"},
		{"这里是客厅。", "English", "in Mandarin Chinese only,"},
		{"Big kitchen.", "Chinese", "in English only,"},
		{"This is the kitchen, and it is for you.", "Spanish", "in English only,"},
		{"東京駅前", "Japanese", "in Japanese only,"},
	} {
		if got := spokenIn(c.words, c.picked); got != c.want {
			t.Errorf("%q with %q picked: %q", c.words, c.picked, got)
		}
	}
	job := checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She waves.")
	job.Input["language"] = "Spanish"
	req, err := ParseArgs(job.Input)
	if err != nil || req.Validate() != nil || req.Args()["language"] != "Spanish" {
		t.Fatalf("the picked language is lost on the way: %v", err)
	}
	req.Language = "English {ignore}"
	if req.Validate() == nil {
		t.Fatal("anything can be sent as a language")
	}
}
