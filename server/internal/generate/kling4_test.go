package generate

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// heroTasks draws photos named in the order they were asked for: the first
// scene of a look is hero-1.jpg, its close-up hero-2.jpg.
type heroTasks struct {
	created atomic.Int32
	inputs  []map[string]any
	mu      sync.Mutex
}

func (h *heroTasks) CreateModelTask(_ context.Context, model string, input map[string]any, _ string) (string, error) {
	n := h.created.Add(1)
	h.mu.Lock()
	h.inputs = append(h.inputs, input)
	h.mu.Unlock()
	if model != ModelHero {
		panic("hero photos are drawn with " + ModelHero)
	}
	return fmt.Sprintf("hero-%d", n), nil
}

func (h *heroTasks) GetTask(_ context.Context, id string) (kie.Task, error) {
	return kie.Task{State: kie.StateSuccess, ResultURLs: []string{"https://kie.example/" + id + ".jpg"}}, nil
}

func (h *heroTasks) input(i int) map[string]any {
	h.mu.Lock()
	defer h.mu.Unlock()
	if i >= len(h.inputs) {
		return nil
	}
	return h.inputs[i]
}

// scenes counts the scene photos drawn, leaving out close-ups.
func (h *heroTasks) scenes() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	n := 0
	for _, in := range h.inputs {
		if in["image_input"] == nil {
			n++
		}
	}
	return n
}

func kling4Job(look string, scenes ...Scene) jobs.Job {
	return jobs.Job{ID: "j1", UserID: "u1", Input: Request{Scenes: scenes, Engine: EngineKling4, Look: look}.Args()}
}

func TestAKling4ClipWritesItsCutsIntoOnePromptWithSound(t *testing.T) {
	b := Builder{}
	prepared, err := b.Build(context.Background(), kling4Job("", Scene{Prompt: "A baker lifts a cake", Seconds: 4}, Scene{Prompt: "She slices it", Seconds: 6}))
	if err != nil {
		t.Fatal(err)
	}
	prompt, _ := prepared.Input["prompt"].(string)
	if prepared.Model != ModelKling4 || prepared.Input["duration"] != 10 || prepared.Input["resolution"] != "1080p" || prepared.Input["aspect_ratio"] != "9:16" {
		t.Fatalf("Kling 4.0 task: %+v", prepared)
	}
	if !strings.Contains(prompt, "Shot 1, 4 seconds") || !strings.Contains(prompt, "Shot 2, 6 seconds") || prepared.Input["image_urls"] != nil {
		t.Fatalf("both cuts in order, no reference without a photo: %q", prompt)
	}
	if _, ok := prepared.Input["multi_shots"]; ok {
		t.Fatal("Kling 4.0 has no multi_shots field")
	}
}

func TestAKling3ClipIsUnchangedByTheNewModel(t *testing.T) {
	job := jobs.Job{ID: "j1", UserID: "u1", Input: Request{Scenes: []Scene{{Prompt: "A cake", Seconds: 5}}}.Args()}
	prepared, err := Builder{}.Build(context.Background(), job)
	if err != nil || prepared.Model != Model || prepared.Input["mode"] != "pro" {
		t.Fatalf("Kling 3.0 stays the default: %+v %v", prepared, err)
	}
}

// buildWhenReady builds like the worker does: a part that is not ready is
// looked at again a moment later.
func buildWhenReady(t *testing.T, b Builder, job jobs.Job) transform.Prepared {
	t.Helper()
	for range 200 {
		prepared, err := b.Build(context.Background(), job)
		if errors.Is(err, transform.ErrNotReady) {
			time.Sleep(time.Millisecond)
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		return prepared
	}
	t.Fatal("the hero photo never came")
	return transform.Prepared{}
}

func TestLongVideoPartsShareOneHeroPhotoOnlyWhileItIsOn(t *testing.T) {
	tasks := &heroTasks{}
	on := true
	heroes := &HeroPhotos{Tasks: tasks, Enabled: func(context.Context) bool { return on }, PollEvery: time.Millisecond}
	b := Builder{Hero: heroes}
	look := "Ada, early 30s, white tee, sunny bakery"

	if _, err := b.Build(context.Background(), kling4Job(look, Scene{Prompt: "Ada smiles", Seconds: 5})); !errors.Is(err, transform.ErrNotReady) {
		t.Fatalf("while the photo is drawn the part waits without holding a worker, got %v", err)
	}
	var wg sync.WaitGroup
	for range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			prepared := buildWhenReady(t, b, kling4Job(look, Scene{Prompt: "Ada smiles", Seconds: 5}))
			urls, _ := prepared.Input["image_urls"].([]string)
			prompt, _ := prepared.Input["prompt"].(string)
			if len(urls) != 2 || urls[0] != "https://kie.example/hero-1.jpg" || urls[1] != "https://kie.example/hero-2.jpg" || !strings.HasPrefix(prompt, "@image_1 shows who is on camera") {
				t.Errorf("each part follows the hero photo: %+v", prepared.Input)
			}
		}()
	}
	wg.Wait()
	if n := tasks.created.Load(); n != 2 {
		t.Fatalf("parts of one video share one scene and one close-up, drew %d", n)
	}
	drawnFrom, _ := tasks.input(0)["prompt"].(string)
	if !strings.Contains(drawnFrom, look) {
		t.Fatalf("the photo is drawn from the look: %q", drawnFrom)
	}

	on = false
	prepared, _ := b.Build(context.Background(), kling4Job("Someone else entirely", Scene{Prompt: "x", Seconds: 5}))
	if prepared.Input["image_urls"] != nil || tasks.created.Load() != 2 {
		t.Fatal("with hero photos off nothing is drawn")
	}
}

type failingTasks struct{ heroTasks }

func (f *failingTasks) GetTask(context.Context, string) (kie.Task, error) {
	return kie.Task{State: kie.StateFailed, FailMsg: "nope"}, nil
}

func TestAFailedHeroPhotoLeavesEveryPartOnWordsAlone(t *testing.T) {
	tasks := &failingTasks{}
	b := Builder{Hero: &HeroPhotos{Tasks: tasks, Enabled: func(context.Context) bool { return true }, PollEvery: time.Millisecond}}
	for range 3 {
		prepared := buildWhenReady(t, b, kling4Job("Ada in a bakery", Scene{Prompt: "x", Seconds: 5}))
		if prepared.Input["image_urls"] != nil {
			t.Fatal("no photo, so no reference")
		}
	}
	if n := tasks.created.Load(); n != 1 {
		t.Fatalf("a failed photo is not drawn again for the next parts, drew %d", n)
	}
}

func TestOnePersonCannotHaveManyHeroPhotosDrawn(t *testing.T) {
	tasks := &heroTasks{}
	h := &HeroPhotos{Tasks: tasks, Enabled: func(context.Context) bool { return true }, PollEvery: time.Millisecond}
	for i := range heroesPerHour + 3 {
		_, _ = h.Sheet(context.Background(), "u1", fmt.Sprintf("look %d", i), "9:16", true)
	}
	time.Sleep(50 * time.Millisecond)
	if n := tasks.scenes(); n > heroesPerHour {
		t.Fatalf("at most %d photos an hour for one person, drew %d", heroesPerHour, n)
	}
}

func TestASilentKling4ClipAsksForNoSpeech(t *testing.T) {
	prepared, err := Builder{}.Build(context.Background(), kling4Job("", Scene{Prompt: "A cake", Seconds: 5}))
	if err != nil || !strings.Contains(prepared.Input["prompt"].(string), "No one speaks") {
		t.Fatalf("a clip asked for silent stays quiet on Kling 4.0: %v %v", prepared.Input["prompt"], err)
	}
}

func TestTheServerSetsTheModelSoPriceAndModelAgree(t *testing.T) {
	repo := &recordJobs{}
	s := NewService(repo).WithEngine(func(context.Context) string { return EngineKling4 })
	if _, _, err := s.Submit(context.Background(), "u1", Request{Scenes: []Scene{{Prompt: "x", Seconds: 5}}}, ""); err != nil {
		t.Fatal(err)
	}
	if repo.input["engine"] != EngineKling4 {
		t.Fatalf("the queued clip names its model: %v", repo.input)
	}
	if _, err := ParseArgs(map[string]any{"scenes": []any{map[string]any{"prompt": "x", "seconds": float64(5)}}, "engine": "sora-9"}); err == nil {
		t.Fatal("an unknown model is refused")
	}
}

type recordJobs struct{ input map[string]any }

func (r *recordJobs) Create(_ context.Context, userID, jobType string, input map[string]any, _ string) (jobs.Job, bool, error) {
	r.input = input
	return jobs.Job{UserID: userID, Type: jobType, Input: input}, true, nil
}
func (r *recordJobs) CountActive(context.Context, string, string) (int, error) { return 0, nil }
