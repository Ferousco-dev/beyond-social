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

var jpeg = append([]byte{0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10, 'J', 'F', 'I', 'F', 0}, make([]byte, 64)...)

type stillModel struct {
	answer string
	err    error
	user   string
	mime   string
}

func (m *stillModel) GenerateJSONFromMedia(_ context.Context, _, user string, media []gemini.Media, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	m.user = user
	if len(media) > 0 {
		m.mime = media[0].MIME
	}
	return []byte(m.answer), gemini.Usage{}, m.err
}

type stillFetcher struct{ data []byte }

func (f stillFetcher) Fetch(context.Context, string, int64) ([]byte, error) { return f.data, nil }

func TestAStillPassesOnlyWhenItLooksLikeARealPhoto(t *testing.T) {
	cases := []struct {
		answer string
		want   bool
	}{
		{`{"looks_real":true,"score":8}`, true},
		{`{"looks_real":true,"score":6}`, true},
		{`{"looks_real":true,"score":5}`, false},
		{`{"looks_real":false,"score":9}`, false},
		{`{"score":9}`, false},
	}
	for _, c := range cases {
		model := &stillModel{answer: c.answer}
		got, err := Stills{Model: model, Fetcher: stillFetcher{jpeg}}.Check(context.Background(), "https://kie.example/a.jpg", "Ada in her bakery")
		if err != nil || got != c.want {
			t.Errorf("%s: passed = %v, %v", c.answer, got, err)
		}
		if !strings.Contains(model.user, "Ada in her bakery") || model.mime != "image/jpeg" {
			t.Fatalf("the model sees the photo and what it was meant to show: %q %q", model.user, model.mime)
		}
	}
}

func TestAStillThatCannotBeCheckedSaysSo(t *testing.T) {
	if _, err := (Stills{Model: &stillModel{err: errors.New("down")}, Fetcher: stillFetcher{jpeg}}).Check(context.Background(), "u", "x"); err == nil {
		t.Fatal("an outage is an error, so the still is kept rather than redrawn")
	}
	if _, err := (Stills{Model: &stillModel{answer: `{"looks_real":true,"score":9}`}, Fetcher: stillFetcher{[]byte("<html>")}}).Check(context.Background(), "u", "x"); err == nil {
		t.Fatal("a file that is not a picture is not sent to the model")
	}
}

func TestATalkingClipIsCheckedForLipsThatMissTheWords(t *testing.T) {
	model := &stillModel{answer: `{"has_problems":true,"score":3,"problems":["lips move on silence at 2s"]}`}
	video := append([]byte{0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'm', 'p', '4', '2'}, make([]byte, 64)...)
	v, err := Checker{Model: &talkSpy{stillModel: model}, Fetcher: stillFetcher{video}}.CheckTalk(context.Background(), jobs.Job{}, "https://kie/talk.mp4")
	if err != nil || !v.Broken {
		t.Fatalf("a mouth that misses the words is a remake: %+v %v", v, err)
	}
}

type talkSpy struct{ *stillModel }

func (s *talkSpy) GenerateJSONFromMedia(ctx context.Context, system, user string, media []gemini.Media, schema *genai.Schema) ([]byte, gemini.Usage, error) {
	if !strings.Contains(system, "lips do not follow the words") {
		return nil, gemini.Usage{}, errors.New("talking clips are checked for lip sync")
	}
	return s.stillModel.GenerateJSONFromMedia(ctx, system, user, media, schema)
}
