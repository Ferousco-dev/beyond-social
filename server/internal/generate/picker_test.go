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
		{EngineSeedance, ModelSeedance, "generate_audio", "720p"},
		{EngineSeedance2, ModelSeedance2, "generate_audio", "720p"},
		{EngineSeedance2Fast, ModelSeedance2Fast, "generate_audio", "720p"},
		{EngineSeedance2Mini, ModelSeedance2Mini, "generate_audio", "720p"},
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
		{"a model not switched on falls back to Seedance", []string{EngineKling3, EngineSeedance}, &stubPicker{pick: EngineHappyWan}, EngineSeedance},
		{"an unknown answer falls back", []string{EngineKling3, EngineHappyWan}, &stubPicker{pick: "sora-9"}, EngineKling3},
		{"a failed pick falls back", []string{EngineKling3, EngineHappyWan}, &stubPicker{err: errors.New("gemini down")}, EngineKling3},
		{"Seedance is the fallback whatever the order", []string{EngineHappyWan, EngineSeedance}, &stubPicker{err: errors.New("gemini down")}, EngineSeedance},
		{"nothing switched on is Seedance", nil, &stubPicker{pick: EngineHappyWan}, DefaultEngine},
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

func TestSeedanceMakesEveryClipUntilAnAdminPicksAnotherModel(t *testing.T) {
	for seconds, want := range map[int]string{8: EngineSeedance2, 3: ""} {
		repo := &recordJobs{}
		if _, _, err := NewService(repo).Submit(context.Background(), "u1", Request{Scenes: []Scene{{Prompt: "A cake", Seconds: seconds}}}, ""); err != nil {
			t.Fatal(err)
		}
		if got, _ := repo.input["engine"].(string); got != want {
			t.Fatalf("a %d second clip was made with %q, want %q", seconds, got, want)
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

func TestGeminiChoosesTheSeedanceModelForEachShotOfARealPerson(t *testing.T) {
	on := []string{EngineKling3, EngineHappyWan, EngineSeedance, EngineSeedance2, EngineSeedance2Fast, EngineSeedance2Mini}
	shot := Request{PersonMediaID: adaPhoto, Look: "Ada in her listing", Scenes: []Scene{{Prompt: "Ada walks into the kitchen", Seconds: 8}}}

	picker, repo := &stubPicker{pick: EngineSeedance2Fast}, &recordJobs{}
	if _, _, err := autoService(repo, on, picker).Submit(context.Background(), "u1", shot, ""); err != nil {
		t.Fatal(err)
	}
	if repo.input["engine"] != EngineSeedance2Fast || len(picker.asked) != 1 {
		t.Fatalf("Gemini is asked once for this shot and its choice is used: %v %v", repo.input, picker.asked)
	}
	for _, offered := range picker.asked[0] {
		if !IsSeedance(offered) {
			t.Fatalf("a real person is only ever filmed by a Seedance model, offered %v", picker.asked[0])
		}
	}

	picker, repo = &stubPicker{pick: EngineKling3}, &recordJobs{}
	if _, _, err := autoService(repo, on, picker).Submit(context.Background(), "u1", shot, ""); err != nil {
		t.Fatal(err)
	}
	if repo.input["engine"] != EngineSeedance2 {
		t.Fatalf("an answer outside the Seedance models falls back to Seedance 2.0, not the dearest: %v", repo.input)
	}

	picker, repo = &stubPicker{pick: EngineSeedance}, &recordJobs{}
	if _, _, err := autoService(repo, []string{EngineKling3, EngineHappyWan}, picker).Submit(context.Background(), "u1", shot, ""); err != nil {
		t.Fatal(err)
	}
	if repo.input["engine"] != EngineHappyWan || len(picker.asked) != 0 {
		t.Fatalf("with no Seedance model switched on a long video keeps its one model: %v %v", repo.input, picker.asked)
	}
}

func TestACheckedClipIsNeverMadeByAModelThatOpensOnThePhoto(t *testing.T) {
	checked := Request{PersonMediaID: adaPhoto, ImageMediaID: livingRoom, OnScreen: OnScreenPerson, Scenes: []Scene{{Prompt: "Ada walks in", Seconds: 4}}}
	services := map[string]func(*recordJobs) *Service{
		"an admin fixed Kling 4.0": func(repo *recordJobs) *Service {
			return NewService(repo).WithEngine(func(context.Context) string { return EngineKling4 })
		},
		"no Seedance switched on": func(repo *recordJobs) *Service {
			return autoService(repo, []string{EngineKling3, EngineHappyWan}, &stubPicker{pick: EngineHappyWan})
		},
	}
	for name, service := range services {
		for _, shown := range []string{OnScreenPerson, OnScreenPlace} {
			repo := &recordJobs{}
			clip := checked
			clip.OnScreen = shown
			if _, _, err := service(repo).Submit(context.Background(), "u1", clip, ""); err != nil {
				t.Fatal(err)
			}
			engine, _ := repo.input["engine"].(string)
			if !IsSeedance(engine) {
				t.Fatalf("%s, %s: made with %q, which opens the clip on the saved photo", name, shown, engine)
			}
		}
	}
}

func TestThePriceShownCoversSeedanceWhenACheckedClipWouldBeSentToIt(t *testing.T) {
	kling := NewService(&recordJobs{}).WithEngine(func(context.Context) string { return EngineKling3 })
	if got := kling.Priced(context.Background(), 8); len(got) != 2 || got[0] != EngineKling3 || got[1] != DefaultEngine {
		t.Fatalf("a checked clip is made by Seedance, so its price must be among those shown: %v", got)
	}
	if got := kling.Priced(context.Background(), 3); len(got) != 1 || got[0] != EngineKling3 {
		t.Fatalf("a clip too short for Seedance is never charged as one: %v", got)
	}
	if got := NewService(&recordJobs{}).Priced(context.Background(), 8); len(got) != 1 || got[0] != DefaultEngine {
		t.Fatalf("with Seedance already on nothing is added: %v", got)
	}
}
