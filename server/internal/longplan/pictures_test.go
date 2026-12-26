package longplan

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"google.golang.org/genai"
)

const planned = `{"parts":[{"shows":"The person strolls in","says":"Hi there.","on_camera":true},{"shows":"The camera drifts","says":"Here is the kitchen.","on_camera":false}]}`

type looker struct {
	repliesInTurn
	seen []gemini.Media
	user string
	err  error
	// first is the answer given to the photos, when it is not planned.
	first  string
	looked int
}

func (l *looker) GenerateJSONFromMedia(_ context.Context, _, user string, media []gemini.Media, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	l.seen, l.user, l.looked = media, user, l.looked+1
	if l.first != "" {
		return []byte(l.first), gemini.Usage{}, l.err
	}
	return []byte(planned), gemini.Usage{}, l.err
}

type ownFiles map[string]string

func (o ownFiles) Load(_ context.Context, userID, id string, _ int64) ([]byte, string, error) {
	if o[id] != userID {
		return nil, "", errors.New("not found")
	}
	return []byte(id), "image/jpeg", nil
}

func planWith(t *testing.T, l *looker) {
	t.Helper()
	l.replies = []string{planned}
	parts, err := New(l).WithPictures(l, ownFiles{"face": "ada", "lounge": "ada", "secret": "bob"}).Plan(context.Background(), Input{Story: "x", Seconds: []int{4, 4}, UserID: "ada", Person: "face", Pictures: []string{"lounge", "secret"}})
	if err != nil || len(parts) != 2 {
		t.Fatalf("parts %+v, err %v", parts, err)
	}
}

func TestTheDirectorSeesOnlyTheirOwnPhotos(t *testing.T) {
	l := &looker{}
	planWith(t, l)
	if len(l.seen) != 2 || string(l.seen[0].Data) != "face" || string(l.seen[1].Data) != "lounge" {
		t.Fatalf("the model was sent %d photos", len(l.seen))
	}
	if !strings.Contains(l.user, "1. the person who talks") || !strings.Contains(l.user, "2. what part 1 is filmed from") {
		t.Fatalf("the photos are not named: %s", l.user)
	}
}

func TestAVideoIsStillPlannedWhenThePhotosGetNoAnswer(t *testing.T) {
	l := &looker{err: errors.New("down")}
	planWith(t, l)
	if len(l.asked) != 1 {
		t.Fatalf("asked %d times with words alone", len(l.asked))
	}
}

func TestASecondTryKeepsTheShotsAndDoesNotSendThePhotosAgain(t *testing.T) {
	l := &looker{}
	l.replies = []string{planned}
	first := `{"parts":[{"shows":"The person walks past the sofa","says":"` + strings.Repeat("word ", 20) + `","on_camera":true},{"shows":"y","says":"","on_camera":false}]}`
	l.first = first
	if _, err := New(l).WithPictures(l, ownFiles{"face": "ada"}).Plan(context.Background(), Input{Story: "x", Seconds: []int{4, 4}, UserID: "ada", Person: "face"}); err != nil {
		t.Fatal(err)
	}
	if l.looked != 1 || len(l.asked) != 1 || !strings.Contains(l.asked[0], "The person walks past the sofa") {
		t.Fatalf("looked %d times, then asked %v", l.looked, l.asked)
	}
}
