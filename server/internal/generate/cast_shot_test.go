package generate

import (
	"context"
	"strings"
	"testing"
	"unicode/utf8"
)

type castDirector struct {
	fakeDirector
	cast    string
	castOut string
	limit   int
}

func (c *castDirector) DirectCast(_ context.Context, brief string, _ int, maxRunes int) (string, error) {
	c.cast, c.limit = brief, maxRunes
	return c.castOut, nil
}

const partBrief = "Part 2 of 4 of one continuous video: the middle. Keep the same person, clothes, place and light as the other parts.\nObjective: sell handmade soap\nSetting: bright kitchen\nTone: warm\nAda rinses a bar of soap under the tap\nSays: \"It smells like fresh lemons\""

func TestAShotOfASavedCastIsShortAndNeverDescribesThemAgain(t *testing.T) {
	d := &castDirector{castOut: "Medium shot: Ada rinses a bar of soap under the tap, then looks up and smiles. The camera drifts in slowly."}
	b := Builder{Director: d, shared: "Every shot of this video keeps the same person, clothes and place (Ada, 40, green apron) and the same light: warm ceiling lights in the room.", light: "warm ceiling lights in the room"}
	got := b.castShot(context.Background(), partBrief, 5, MaxShotRunes-personTagCost, "")
	if d.got != "" {
		t.Fatal("a cast shot went to the long recipe that describes skin, clothes and rooms")
	}
	for _, note := range []string{"Part 2 of 4", "Objective", "Tone:", "Ada, 40, green apron"} {
		if strings.Contains(d.cast, note) || strings.Contains(got, note) {
			t.Fatalf("a planner's note or the look reached a cast shot: %q", note)
		}
	}
	if !strings.Contains(d.cast, "Ada rinses a bar of soap under the tap") || !strings.Contains(d.cast, `Says: "It smells like fresh lemons"`) {
		t.Fatalf("what is seen and said must reach the writer: %s", d.cast)
	}
	if d.limit > castShotRunes {
		t.Fatalf("the writer was given %d characters; a cast shot is at most %d", d.limit, castShotRunes)
	}
	if !strings.HasPrefix(got, d.castOut) || !strings.Contains(got, "warm ceiling lights in the room") {
		t.Fatalf("the shot is the short direction and the one light: %s", got)
	}
	if n := utf8.RuneCountInString(got); n > castShotRunes+120 {
		t.Fatalf("a cast shot ran to %d characters", n)
	}
}

func TestACastShotWithNoWriterIsStillCleanAndInsideTheLimit(t *testing.T) {
	long := partBrief + "\n" + strings.Repeat("She folds a towel. ", 60)
	for _, d := range []Director{nil, &fakeDirector{out: "ignored"}, &castDirector{castOut: "  "}} {
		got := Builder{Director: d, light: "soft daylight from a window on the left"}.castShot(context.Background(), long, 5, MaxShotRunes-personTagCost, "")
		if !strings.Contains(got, "Ada rinses a bar of soap") || strings.Contains(got, "Objective") || strings.Contains(got, "Part 2 of 4") {
			t.Fatalf("the fallback is what the camera sees, nothing else: %s", got)
		}
		if utf8.RuneCountInString(got) > MaxShotRunes-personTagCost || !strings.Contains(got, "soft daylight from a window on the left") {
			t.Fatalf("over the limit or missing the light (%d): %s", utf8.RuneCountInString(got), got)
		}
	}
}

func TestNoPromptAsksForFlaws(t *testing.T) {
	texts := map[string]string{"director": directorSystem, "cast director": castDirectorSystem, "fallback": realismSuffix, "cast photo": ScenePrompt("Ada in her bakery"), "cast tail": castTail("x", false), "held tail": castTail("x", true)}
	for name, text := range texts {
		for _, flaw := range []string{"blemish", "oily", "lint", "cluttered", "messy", "scuffed", "pores"} {
			if strings.Contains(strings.ToLower(text), flaw) {
				t.Errorf("the %s prompt asks for %q; a model asked for flaws draws them far too strongly", name, flaw)
			}
		}
	}
	if !strings.Contains(castDirectorSystem, "Do not describe") {
		t.Error("the cast writer must be told not to describe the person or place again")
	}
}

func TestAPartOfALongVideoWithASavedCastUsesTheShortShot(t *testing.T) {
	tasks := &heroTasks{}
	d := &castDirector{castOut: "Ada lifts the cake toward the camera."}
	b := Builder{Hero: stillsOn(tasks, nil), Director: d}
	prepared := buildWhenReady(t, b, kling3Job("Ada, early 30s, white tee, sunny bakery", Scene{Prompt: "Ada lifts a cake", Seconds: 4}, Scene{Prompt: "She slices it", Seconds: 6}))
	for _, shot := range prepared.Input["multi_prompt"].([]map[string]any) {
		text := shot["prompt"].(string)
		if !strings.HasPrefix(text, d.castOut) || strings.Contains(text, "white tee") || !strings.HasSuffix(text, " "+PersonTag) {
			t.Fatalf("a part with a saved cast is the short shot, without the look in words: %q", text)
		}
	}
	if d.got != "" {
		t.Fatal("the long recipe was used for a part with a saved cast")
	}
}
