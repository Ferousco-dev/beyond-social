package quality

import (
	"context"
	"errors"
	"strings"
	"testing"

	"google.golang.org/genai"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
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
