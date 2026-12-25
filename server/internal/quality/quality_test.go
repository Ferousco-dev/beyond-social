package quality

import (
	"context"
	"errors"
	"strings"
	"testing"

	"google.golang.org/genai"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

func TestABrokenVerdictMustNameAProblem(t *testing.T) {
	for raw, want := range map[string]bool{
		`{"has_problems":true,"score":2,"problems":["six fingers at 2 s"]}`: true,
		`{"has_problems":true,"score":2,"problems":["  "]}`:                 false,
		`{"has_problems":false,"score":9,"problems":["slightly soft"]}`:     false,
	} {
		v, err := Decode([]byte(raw))
		if err != nil || v.Broken != want {
			t.Errorf("%s: broken=%v err=%v, want broken=%v", raw, v.Broken, err, want)
		}
		if !v.Broken && len(v.Problems) != 0 {
			t.Errorf("%s: a clip that passes carries no problems, got %v", raw, v.Problems)
		}
	}
}

func TestAVerdictIsBounded(t *testing.T) {
	long := strings.Repeat("é", 200)
	v, err := Decode([]byte(`{"has_problems":true,"score":40,"problems":["` + long + `","b","c","d","e","f"]}`))
	if err != nil {
		t.Fatal(err)
	}
	if v.Score != 10 || len(v.Problems) != maxProblems || len(v.Problems[0]) > maxProblemText || !strings.HasSuffix(v.Problems[0], "é") {
		t.Fatalf("score kept in 1-10, at most %d problems of %d bytes, cut on a character: %+v", maxProblems, maxProblemText, v)
	}
}

type model struct {
	rules string
	user  string
	media []gemini.Media
	err   error
}

func (m *model) GenerateJSONFromMedia(_ context.Context, rules, user string, media []gemini.Media, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	m.rules, m.user, m.media = rules, user, media
	return []byte(`{"has_problems":false,"score":8,"problems":[]}`), gemini.Usage{}, m.err
}

type fetcher struct{ data []byte }

func (f fetcher) Fetch(context.Context, string, int64) ([]byte, error) { return f.data, nil }

var mp4 = append([]byte{0, 0, 0, 0x18}, []byte("ftypmp42 padding")...)

func TestTheCheckWatchesTheClipKnowingWhatWasAsked(t *testing.T) {
	m := &model{}
	job := jobs.Job{Input: map[string]any{"scenes": []any{map[string]any{"prompt": "A baker lifts a chocolate cake", "seconds": float64(5)}}}}
	v, err := Checker{Model: m, Fetcher: fetcher{data: mp4}}.Check(context.Background(), job, "https://cdn.kie/out.mp4")
	if err != nil || v.Broken {
		t.Fatalf("verdict %+v err %v", v, err)
	}
	if !strings.Contains(m.user, "A baker lifts a chocolate cake") || len(m.media) != 1 || m.media[0].MIME != "video/mp4" {
		t.Fatalf("the model gets the direction and the clip: %q %+v", m.user, m.media)
	}
}

func TestACheckThatCannotRunIsAnError(t *testing.T) {
	if _, err := (Checker{Model: &model{}, Fetcher: fetcher{data: []byte("not a video")}}).Check(context.Background(), jobs.Job{}, "u"); err == nil {
		t.Fatal("a file that is not a video cannot be checked")
	}
	if _, err := (Checker{Model: &model{err: errors.New("down")}, Fetcher: fetcher{data: mp4}}).Check(context.Background(), jobs.Job{}, "u"); err == nil {
		t.Fatal("a model error is returned so the clip is delivered unchecked")
	}
}

func TestAFifteenSecondBestQualityClipIsSmallEnoughToCheck(t *testing.T) {
	const bestQualityFifteenSeconds = 30 << 20
	if MaxClipBytes < bestQualityFifteenSeconds {
		t.Fatalf("clips up to %d bytes are checked; a 15 s best quality clip runs to about %d, so it would go out unchecked", MaxClipBytes, bestQualityFifteenSeconds)
	}
}

func TestTheCheckJudgesThePromptTheModelWasGiven(t *testing.T) {
	m := &model{}
	job := jobs.Job{
		Input:  map[string]any{"scenes": []any{map[string]any{"prompt": "Objective: sell cakes", "seconds": float64(5)}}},
		Result: map[string]any{"sent_prompts": []any{"A baker lifts a chocolate cake, soft window light from the left"}},
	}
	if _, err := (Checker{Model: m, Fetcher: fetcher{data: mp4}}).Check(context.Background(), job, "https://cdn.kie/out.mp4"); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(m.user, "soft window light from the left") || strings.Contains(m.user, "Objective") {
		t.Fatalf("the check reads what the model was told, not the brief: %q", m.user)
	}
}

func TestAClipWhereThePersonTalksIsCheckedForLipsThatMissTheWords(t *testing.T) {
	talking := map[string]any{"sound": true, "scenes": []any{map[string]any{"prompt": "She walks into the kitchen\nSays: This is the kitchen.", "seconds": float64(8)}}}
	silent := map[string]any{"sound": true, "scenes": []any{map[string]any{"prompt": "She walks into the kitchen", "seconds": float64(8)}}}
	muted := map[string]any{"scenes": []any{map[string]any{"prompt": "She walks in\nSays: This is the kitchen.", "seconds": float64(8)}}}
	for name, c := range map[string]struct {
		input map[string]any
		talk  bool
	}{"talking": {talking, true}, "no words": {silent, false}, "sound off": {muted, false}} {
		m := &model{}
		if _, err := (Checker{Model: m, Fetcher: fetcher{data: mp4}}).Check(context.Background(), jobs.Job{Input: c.input}, "https://cdn.kie/out.mp4"); err != nil {
			t.Fatal(err)
		}
		if got := m.rules == talkSystem; got != c.talk {
			t.Errorf("%s: checked for lips %v, want %v", name, got, c.talk)
		}
		if !strings.Contains(m.user, "She walks") {
			t.Errorf("%s: the check still reads what was asked: %q", name, m.user)
		}
	}
}
