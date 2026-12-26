package longplan

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"github.com/Ferousco-dev/beyond-social/server/internal/speech"
	"google.golang.org/genai"
)

func TestEveryLineIsWrittenTheWayPeopleTalk(t *testing.T) {
	for name, prompt := range map[string]string{"system": system, "tourSystem": tourSystem, "adjustSystem": adjustSystem} {
		if !strings.Contains(prompt, speech.Rule) {
			t.Errorf("%s writes spoken words: it must carry speech.Rule", name)
		}
	}
}

func TestARoomWithNobodyInItIsShownWithOneSmallMove(t *testing.T) {
	if !strings.Contains(roomRules, "one small, slow camera move across what the picture already shows") {
		t.Fatal("a long move makes the video model invent the parts of the room the picture does not show")
	}
}

type repliesInTurn struct {
	replies []string
	asked   []string
}

func (r *repliesInTurn) GenerateJSON(_ context.Context, _, user string, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	reply := r.replies[min(len(r.asked), len(r.replies)-1)]
	r.asked = append(r.asked, user)
	return []byte(reply), gemini.Usage{}, nil
}

func TestALineTooLongToSayIsWrittenAgainOnce(t *testing.T) {
	long := `{"parts":[{"shows":"x","says":"` + strings.Repeat("word ", 20) + `","on_camera":true}]}`
	model := &repliesInTurn{replies: []string{long, `{"parts":[{"shows":"x","says":"Here is the kitchen.","on_camera":true}]}`}}
	parts, err := New(model).Plan(context.Background(), Input{Story: "x", Seconds: []int{4}})
	if err != nil || parts[0].Says != "Here is the kitchen." {
		t.Fatalf("parts %+v, err %v", parts, err)
	}
	if !strings.Contains(model.asked[0], "part 1 at most 8") || !strings.Contains(model.asked[1], "says 20 words") {
		t.Fatalf("the model was not told what fits: %q", model.asked)
	}

	stubborn := &repliesInTurn{replies: []string{long}}
	if _, err := New(stubborn).Plan(context.Background(), Input{Story: "x", Seconds: []int{4}}); !errors.Is(err, ErrBadPlan) || len(stubborn.asked) != 2 {
		t.Fatalf("asked %d times, err %v; want 2 and ErrBadPlan", len(stubborn.asked), err)
	}
}

func TestGeminiDirectsWhatTheBodyAndTheCameraDo(t *testing.T) {
	for _, want := range []string{"You are the director", "one continuous action tied to the words", "While they speak the camera stays close", "Their face stays towards the camera"} {
		if !strings.Contains(roomRules, want) {
			t.Errorf("the plan no longer directs movement: missing %q", want)
		}
	}
}

func TestAPlanThatCannotBeReadIsAskedForAgain(t *testing.T) {
	model := &repliesInTurn{replies: []string{`{"parts":[{"shows":"","says":"Hi","on_camera":true}]}`, `{"parts":[{"shows":"He strolls in","says":"Hi there.","on_camera":true}]}`}}
	parts, err := New(model).Plan(context.Background(), Input{Story: "x", Seconds: []int{4}})
	if err != nil || parts[0].Shows != "He strolls in" {
		t.Fatalf("parts %+v, err %v; a plan lost here becomes a chopped script with no movement", parts, err)
	}
}

func TestALineStillTooLongKeepsItsWholeSentencesAndItsShot(t *testing.T) {
	model := &repliesInTurn{replies: []string{`{"parts":[{"shows":"He strolls in","says":"Here is the kitchen. You get a counter with room for four stools and a big window too.","on_camera":true}]}`}}
	parts, err := New(model).Plan(context.Background(), Input{Story: "x", Seconds: []int{4}})
	if err != nil || parts[0].Says != "Here is the kitchen." || parts[0].Shows != "He strolls in" {
		t.Fatalf("parts %+v, err %v", parts, err)
	}
}
