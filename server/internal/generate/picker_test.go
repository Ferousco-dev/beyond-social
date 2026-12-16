package generate

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

func omniJob(engine, look string, sound bool, scenes ...Scene) jobs.Job {
	return jobs.Job{ID: "j1", UserID: "u1", Input: Request{Scenes: scenes, Engine: engine, Look: look, Sound: sound}.Args()}
}

func TestSeedanceAndHappyWanGetTheirOwnFieldsAndKeepSoundAsAsked(t *testing.T) {
	cases := []struct {
		engine, model, sound, res string
	}{
		{EngineSeedance, ModelSeedance, "generate_audio", "1080p"},
		{EngineHappyWan, ModelHappyWan, "audio", "1080P"},
	}
	for _, c := range cases {
		for _, sound := range []bool{true, false} {
			prepared, err := Builder{}.Build(context.Background(), omniJob(c.engine, "", sound, Scene{Prompt: "A baker lifts a cake", Seconds: 4}, Scene{Prompt: "She slices it", Seconds: 6}))
			if err != nil {
				t.Fatal(err)
			}
			prompt, _ := prepared.Input["prompt"].(string)
			if prepared.Model != c.model || prepared.Input["duration"] != 10 || prepared.Input["resolution"] != c.res || prepared.Input[c.sound] != sound || prepared.Input["aspect_ratio"] != "9:16" {
				t.Fatalf("%s task: %+v", c.engine, prepared.Input)
			}
			if !strings.Contains(prompt, "Shot 1, 4 seconds") || !strings.Contains(prompt, "Shot 2, 6 seconds") {
				t.Fatalf("%s keeps both cuts in order: %q", c.engine, prompt)
			}
		}
	}
}

func TestANewModelGetsReferencePicturesOrAFirstFrameNeverBoth(t *testing.T) {
	for _, engine := range []string{EngineSeedance, EngineHappyWan} {
		heroes := &HeroPhotos{Tasks: &heroTasks{}, Enabled: func(context.Context) bool { return true }, PollEvery: time.Millisecond}
		b := Builder{Hero: heroes}
		prepared := buildWhenReady(t, b, omniJob(engine, "Ada, early 30s, white tee, sunny bakery", false, Scene{Prompt: "Ada smiles", Seconds: 5}))
		urls, _ := prepared.Input["reference_image_urls"].([]string)
		prompt, _ := prepared.Input["prompt"].(string)
		if len(urls) != 2 || !strings.HasPrefix(prompt, "The first picture shows who is on camera") {
			t.Fatalf("%s: a long video's part follows the person's pictures: %+v", engine, prepared.Input)
		}
		if _, both := prepared.Input["first_frame_url"]; both {
			t.Fatalf("%s refuses a first frame next to reference pictures: %+v", engine, prepared.Input)
		}
	}
}

type stubPicker struct {
	pick  string
	err   error
	asked [][]string
}

func (p *stubPicker) Pick(_ context.Context, _ Request, allowed []string) (string, error) {
	p.asked = append(p.asked, allowed)
	return p.pick, p.err
}

func autoService(repo *recordJobs, allowed []string, picker Picker) *Service {
	return NewService(repo).
		WithEngine(func(context.Context) string { return EngineAuto }).
		WithAutomatic(func(context.Context) []string { return allowed }, picker)
}

func TestGeminiOnlyEverChoosesAModelThatIsSwitchedOn(t *testing.T) {
	clip := Request{Scenes: []Scene{{Prompt: "A woman talks to her phone about her bakery", Seconds: 8}}}
	cases := []struct {
		name    string
		allowed []string
		picker  *stubPicker
		want    string
	}{
		{"a good pick is used", []string{EngineKling3, EngineSeedance}, &stubPicker{pick: EngineSeedance}, EngineSeedance},
		{"a model not switched on falls back to Kling 3.0", []string{EngineKling3, EngineSeedance}, &stubPicker{pick: EngineHappyWan}, EngineKling3},
		{"an unknown answer falls back", []string{EngineKling3, EngineHappyWan}, &stubPicker{pick: "sora-9"}, EngineKling3},
		{"a failed pick falls back", []string{EngineKling3, EngineHappyWan}, &stubPicker{err: errors.New("gemini down")}, EngineKling3},
		{"without Kling 3.0 the first switched-on model is the fallback", []string{EngineHappyWan, EngineSeedance}, &stubPicker{err: errors.New("gemini down")}, EngineHappyWan},
		{"nothing switched on is Kling 3.0", nil, &stubPicker{pick: EngineHappyWan}, EngineKling3},
	}
	for _, c := range cases {
		repo := &recordJobs{}
		if _, _, err := autoService(repo, c.allowed, c.picker).Submit(context.Background(), "u1", clip, ""); err != nil {
			t.Fatal(err)
		}
		got, _ := repo.input["engine"].(string)
		if got != c.want {
			t.Errorf("%s: made with %q, want %q", c.name, got, c.want)
		}
	}
}

func TestAClipTooShortForSeedanceIsNeverSentToIt(t *testing.T) {
	picker := &stubPicker{pick: EngineSeedance}
	repo := &recordJobs{}
	short := Request{Scenes: []Scene{{Prompt: "A cake", Seconds: 3}}}
	if _, _, err := autoService(repo, []string{EngineSeedance, EngineHappyWan}, picker).Submit(context.Background(), "u1", short, ""); err != nil {
		t.Fatal(err)
	}
	if repo.input["engine"] != EngineHappyWan || len(picker.asked) != 0 {
		t.Fatalf("Seedance makes 4 seconds or more, so a 3 second clip goes to HappyWan without asking: %v %v", repo.input, picker.asked)
	}
}

func TestAnAdminsFixedModelIsUsedWithoutAskingGemini(t *testing.T) {
	picker := &stubPicker{pick: EngineKling3}
	repo := &recordJobs{}
	s := NewService(repo).WithEngine(func(context.Context) string { return EngineHappyWan }).
		WithAutomatic(func(context.Context) []string { return []string{EngineKling3, EngineSeedance} }, picker)
	if _, _, err := s.Submit(context.Background(), "u1", Request{Scenes: []Scene{{Prompt: "x", Seconds: 5}}}, ""); err != nil {
		t.Fatal(err)
	}
	if repo.input["engine"] != EngineHappyWan || len(picker.asked) != 0 {
		t.Fatalf("a fixed model is not second-guessed: %v %v", repo.input, picker.asked)
	}
}

func TestEveryPartOfALongVideoGetsTheSameModel(t *testing.T) {
	picker := &stubPicker{pick: EngineSeedance}
	repo := &recordJobs{}
	s := autoService(repo, []string{EngineSeedance, EngineKling3, EngineHappyWan}, picker)
	var made []any
	for _, seconds := range []int{3, 8, 15} {
		part := Request{Look: "Ada, early 30s, white tee, sunny bakery", Scenes: []Scene{{Prompt: "Ada talks", Seconds: seconds}}}
		if _, _, err := s.Submit(context.Background(), "u1", part, ""); err != nil {
			t.Fatal(err)
		}
		made = append(made, repo.input["engine"])
	}
	if made[0] != EngineHappyWan || made[1] != EngineHappyWan || made[2] != EngineHappyWan || len(picker.asked) != 0 {
		t.Fatalf("parts of one video keep one model so the person stays the same: %v, asked %v", made, picker.asked)
	}
}
