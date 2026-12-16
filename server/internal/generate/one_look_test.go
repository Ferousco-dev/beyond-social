package generate

import (
	"context"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

type briefs struct{ got []string }

func (b *briefs) Direct(_ context.Context, brief string, _ int, _ bool, _ int) (string, error) {
	b.got = append(b.got, brief)
	return "shot", nil
}

func TestEveryPartOfAVideoIsDirectedWithTheSameLookAndLight(t *testing.T) {
	d := &briefs{}
	b := Builder{Director: d}
	for i, prompt := range []string{"Ada opens the bakery door", "Ada lifts a cake", "Ada hands a box to a customer"} {
		req := Request{Scenes: []Scene{{Prompt: prompt, Seconds: 5}}, Look: "Ada, early 30s, flour on her apron, small corner bakery", AspectRatio: "9:16"}
		job := jobs.Job{ID: "j" + string(rune('1'+i)), UserID: "u1", Input: req.Args()}
		if _, err := b.Build(context.Background(), job); err != nil {
			t.Fatal(err)
		}
	}
	if len(d.got) != 3 {
		t.Fatalf("directed %d shots", len(d.got))
	}
	line := sharedLook(Request{Look: "Ada, early 30s, flour on her apron, small corner bakery"})
	for _, brief := range d.got {
		if !strings.Contains(brief, line) || !strings.Contains(brief, "light") {
			t.Fatalf("every part carries the same look and one named light, word for word: %q", brief)
		}
	}
}

func TestTheShotsOfOneClipShareOneLight(t *testing.T) {
	d := &briefs{}
	req := Request{Scenes: []Scene{{Prompt: "A man pours coffee", Seconds: 4}, {Prompt: "He sips it by the window", Seconds: 4}}, AspectRatio: "9:16"}
	if _, err := (Builder{Director: d}).Build(context.Background(), jobs.Job{ID: "j", UserID: "u", Input: req.Args()}); err != nil {
		t.Fatal(err)
	}
	if len(d.got) != 2 || !strings.Contains(d.got[0], sharedLook(req)) || !strings.Contains(d.got[1], sharedLook(req)) {
		t.Fatalf("both cuts are lit the same way: %q", d.got)
	}
}
