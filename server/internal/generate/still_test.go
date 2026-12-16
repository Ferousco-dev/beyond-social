package generate

import (
	"context"
	"errors"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
)

func stillsOn(tasks Tasks, check StillCheck) *HeroPhotos {
	return &HeroPhotos{Tasks: tasks, Enabled: func(context.Context) bool { return true }, Check: check, PollEvery: time.Millisecond, Wait: time.Second}
}

func kling3Job(look string, scenes ...Scene) jobs.Job {
	return jobs.Job{ID: "j1", UserID: "u1", Input: Request{Scenes: scenes, Look: look}.Args()}
}

func TestEveryPartOfALongVideoKeepsThePersonOnKling3(t *testing.T) {
	tasks := &heroTasks{}
	b := Builder{Hero: stillsOn(tasks, nil)}
	look := "Ada, early 30s, white tee, sunny bakery"
	for range 3 {
		prepared := buildWhenReady(t, b, kling3Job(look, Scene{Prompt: "Ada lifts a cake", Seconds: 4}, Scene{Prompt: "She slices it", Seconds: 6}))
		elements, _ := prepared.Input["kling_elements"].([]map[string]any)
		if prepared.Model != Model || len(elements) != 1 {
			t.Fatalf("a long video's part names the person to keep: %+v", prepared.Input)
		}
		urls, _ := elements[0]["element_input_urls"].([]string)
		if elements[0]["name"] != PersonElement || len(urls) != 2 || urls[0] != "https://kie.example/hero-2.jpg" || urls[1] != "https://kie.example/hero-1.jpg" {
			t.Fatalf("the person is the close-up and the scene: %+v", elements[0])
		}
		for _, shot := range prepared.Input["multi_prompt"].([]map[string]any) {
			if !strings.HasSuffix(shot["prompt"].(string), " "+PersonTag) {
				t.Fatalf("every shot names the person after its text, as Kling's docs show: %q", shot["prompt"])
			}
		}
		if prepared.Input["image_urls"] != nil || prepared.Input["aspect_ratio"] != "9:16" {
			t.Fatal("parts do not all open on the same frame")
		}
	}
	if n := tasks.created.Load(); n != 2 {
		t.Fatalf("one scene and one close-up for the whole video, drew %d", n)
	}
}

func TestAClipOnItsOwnOpensOnAStillDrawnFromIt(t *testing.T) {
	tasks := &heroTasks{}
	b := Builder{Hero: stillsOn(tasks, nil)}
	prepared := buildWhenReady(t, b, kling3Job("", Scene{Prompt: "Objective: sell trainers\nTarget audience: runners\nA woman unboxes trainers on her bed", Seconds: 5}))
	urls, _ := prepared.Input["image_urls"].([]string)
	if len(urls) != 1 || urls[0] != "https://kie.example/hero-1.jpg" || prepared.Input["aspect_ratio"] != nil {
		t.Fatalf("the clip opens on its still: %+v", prepared.Input)
	}
	if prepared.Input["kling_elements"] != nil || strings.Contains(prepared.Input["prompt"].(string), PersonTag) {
		t.Fatal("a clip on its own needs no person to keep")
	}
	drawnFrom, _ := tasks.input(0)["prompt"].(string)
	if !strings.Contains(drawnFrom, "A woman unboxes trainers on her bed") || !strings.Contains(drawnFrom, "phone") || strings.Contains(drawnFrom, "Objective") || strings.Contains(drawnFrom, "audience") {
		t.Fatalf("the still is a phone photo of the clip: %q", drawnFrom)
	}
	if n := tasks.created.Load(); n != 1 {
		t.Fatalf("a clip on its own pays for one photo, no close-up; drew %d", n)
	}
}

func TestAnAttachedPictureIsUsedAndNothingIsDrawn(t *testing.T) {
	tasks := &heroTasks{}
	b := Builder{Hero: stillsOn(tasks, nil), Pictures: pictures{}, Uploader: uploads{}}
	job := jobs.Job{ID: "j1", UserID: "u1", Input: Request{Scenes: []Scene{{Prompt: "x", Seconds: 5}}, ImageMediaID: "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10", Look: "Ada"}.Args()}
	prepared, err := b.Build(context.Background(), job)
	if err != nil {
		t.Fatal(err)
	}
	urls, _ := prepared.Input["image_urls"].([]string)
	if len(urls) != 1 || urls[0] != "https://kie.example/upload" || prepared.Input["kling_elements"] != nil || tasks.created.Load() != 0 {
		t.Fatalf("the person's own picture wins: %+v, drew %d", prepared.Input, tasks.created.Load())
	}
}

func TestAStillThatLooksFakeIsDrawnAgainBeforeAnyVideo(t *testing.T) {
	tasks := &heroTasks{}
	var checked atomic.Int32
	check := func(_ context.Context, url, _ string) (bool, error) {
		checked.Add(1)
		return url != "https://kie.example/hero-1.jpg", nil
	}
	b := Builder{Hero: stillsOn(tasks, check)}
	prepared := buildWhenReady(t, b, kling3Job("", Scene{Prompt: "A man pours coffee", Seconds: 5}))
	urls, _ := prepared.Input["image_urls"].([]string)
	if len(urls) != 1 || urls[0] != "https://kie.example/hero-2.jpg" {
		t.Fatalf("the clip opens on the redrawn still: %+v", prepared.Input)
	}
	if checked.Load() != 1 || tasks.scenes() != 2 {
		t.Fatalf("one check and one redraw, checked %d, drew %d scenes", checked.Load(), tasks.scenes())
	}
}

func TestAStillIsRedrawnAtMostOnce(t *testing.T) {
	tasks := &heroTasks{}
	b := Builder{Hero: stillsOn(tasks, func(context.Context, string, string) (bool, error) { return false, nil })}
	buildWhenReady(t, b, kling3Job("", Scene{Prompt: "A man pours coffee", Seconds: 5}))
	if n := tasks.scenes(); n != 2 {
		t.Fatalf("a still that keeps failing costs two photos at most, drew %d", n)
	}
}

func TestACheckThatCannotRunKeepsTheStill(t *testing.T) {
	tasks := &heroTasks{}
	b := Builder{Hero: stillsOn(tasks, func(context.Context, string, string) (bool, error) { return false, errors.New("gemini down") })}
	prepared := buildWhenReady(t, b, kling3Job("", Scene{Prompt: "A man pours coffee", Seconds: 5}))
	if urls, _ := prepared.Input["image_urls"].([]string); len(urls) != 1 || urls[0] != "https://kie.example/hero-1.jpg" || tasks.scenes() != 1 {
		t.Fatalf("an outage does not cost another photo: %+v", prepared.Input)
	}
}

type noPortrait struct{ heroTasks }

func (n *noPortrait) GetTask(ctx context.Context, id string) (kie.Task, error) {
	if id == "hero-2" {
		return kie.Task{State: kie.StateFailed, FailMsg: "nope"}, nil
	}
	return n.heroTasks.GetTask(ctx, id)
}

func TestWithoutAClose_upThePartIsMadeFromWordsAndItsLook(t *testing.T) {
	tasks := &noPortrait{}
	b := Builder{Hero: stillsOn(tasks, nil)}
	prepared := buildWhenReady(t, b, kling3Job("Ada in her bakery", Scene{Prompt: "Ada smiles", Seconds: 5}))
	if prepared.Input["kling_elements"] != nil || prepared.Input["image_urls"] != nil {
		t.Fatalf("Kling needs two pictures of a person, so one is not sent: %+v", prepared.Input)
	}
}

func TestTheShotStaysWithinKlingsLimitWithThePersonNamed(t *testing.T) {
	tasks := &heroTasks{}
	b := Builder{Hero: stillsOn(tasks, nil)}
	long := strings.TrimSpace(strings.Repeat("word ", 99))
	prepared := buildWhenReady(t, b, kling3Job("Ada", Scene{Prompt: long, Seconds: 4}, Scene{Prompt: long, Seconds: 4}))
	for _, shot := range prepared.Input["multi_prompt"].([]map[string]any) {
		if n := len([]rune(shot["prompt"].(string))) - len(PersonTag) + 37; n > MaxShotRunes {
			t.Fatalf("Kling counts @person as 37 characters; the shot is %d", n)
		}
	}
}

type pictures struct{}

func (pictures) Load(context.Context, string, string, int64) ([]byte, string, error) {
	return []byte("jpg"), "image/jpeg", nil
}

type uploads struct{}

func (uploads) Upload(context.Context, string, string, []byte) (string, error) {
	return "https://kie.example/upload", nil
}
