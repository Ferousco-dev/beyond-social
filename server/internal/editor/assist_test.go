package editor

import (
	"context"
	"slices"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"google.golang.org/genai"
)

type stubClient struct {
	out    string
	prompt string
}

func (s *stubClient) GenerateJSON(_ context.Context, _, user string, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	s.prompt = user
	return []byte(s.out), gemini.Usage{}, nil
}

func TestDecodeReply(t *testing.T) {
	good := `{"reply":" Done. ","operations":[{"op":"seek","item_id":"","text":"","at":3,"start":0,"duration":0,"edge":"","volume":0,"color":"","size":0,"y":0,"speed":0}]}`
	r, err := DecodeReply([]byte(good))
	if err != nil || r.Reply != "Done." || len(r.Operations) != 1 || r.Operations[0].At != 3 {
		t.Fatalf("%+v %v", r, err)
	}
	for name, bad := range map[string]string{
		"unknown op":    `{"reply":"x","operations":[{"op":"format_disk"}]}`,
		"unknown field": `{"reply":"x","operations":[],"extra":1}`,
		"broken":        `{`,
	} {
		if _, err := DecodeReply([]byte(bad)); err == nil {
			t.Errorf("%s accepted", name)
		}
	}
	many := `{"reply":"x","operations":[` + strings.Repeat(`{"op":"seek"},`, MaxOperations) + `{"op":"add_text","text":"` + strings.Repeat("a", maxTextRunes+50) + `"}]}`
	trimmed, err := DecodeReply([]byte(many))
	if err != nil || len(trimmed.Operations) != MaxOperations {
		t.Fatalf("too many operations must be trimmed, not refused: %d %v", len(trimmed.Operations), err)
	}
	long, err := DecodeReply([]byte(`{"reply":"x","operations":[{"op":"add_text","text":"` + strings.Repeat("a", maxTextRunes+50) + `"}]}`))
	if err != nil || len([]rune(long.Operations[0].Text)) != maxTextRunes {
		t.Fatalf("long text must be trimmed, not refused: %v", err)
	}
}

func TestTheAssistantReplyShapeIsSimpleEnoughForGemini(t *testing.T) {
	var walk func(*genai.Schema)
	walk = func(s *genai.Schema) {
		if s == nil {
			return
		}
		if s.MaxLength != nil || s.MaxItems != nil {
			t.Fatalf("a length or count limit makes Gemini refuse the schema as too complex: %+v", s)
		}
		for _, p := range s.Properties {
			walk(p)
		}
		walk(s.Items)
	}
	walk(assistSchema())
}

func TestTheAssistantCanStyleCaptionsLikeAReference(t *testing.T) {
	r, err := DecodeReply([]byte(`{"reply":"Done","operations":[{"op":"set_caption_preset","item_id":"","text":"pop","at":0,"start":0,"duration":0,"edge":"","volume":0,"color":"","size":0,"y":0,"speed":0},{"op":"emphasize_words","item_id":"","text":"West Side, pool","at":0,"start":0,"duration":0,"edge":"","volume":0,"color":"#3ddc84","size":0,"y":0,"speed":0}]}`))
	if err != nil || len(r.Operations) != 2 {
		t.Fatalf("caption styling refused: %v", err)
	}
	if !strings.Contains(assistSystem, "set_caption_preset") || !strings.Contains(assistSystem, "emphasize_words") || !strings.Contains(assistSystem, "without asking first") {
		t.Fatal("the assistant is not told how to make captions pop on its own")
	}
}

func TestAssistSendsStateAndHistory(t *testing.T) {
	stub := &stubClient{out: `{"reply":"ok","operations":[]}`}
	r, err := NewModelAssistant(stub).Assist(context.Background(), []Turn{{Role: "user", Content: "hi"}}, "cut it", `{"items":[]}`, "user: a trail running shoe ad")
	if err != nil || r.Reply != "ok" {
		t.Fatalf("%+v %v", r, err)
	}
	for _, want := range []string{`{"items":[]}`, "user: hi", "Latest message: cut it", "trail running shoe ad"} {
		if !strings.Contains(stub.prompt, want) {
			t.Errorf("prompt lacks %q", want)
		}
	}
}

func TestASceneWithSomeoneTalkingCarriesTheirWords(t *testing.T) {
	r, err := DecodeReply([]byte(`{"reply":"Here it is","operations":[{"op":"next_scene","text":"She stands in the kitchen","duration":6,"says":" Come and see this kitchen. ","on_camera":true}]}`))
	if err != nil || r.Operations[0].Says != "Come and see this kitchen." || !r.Operations[0].OnCamera {
		t.Fatalf("the spoken words were lost, so the clip would be silent: %+v %v", r, err)
	}
	item := assistSchema().Properties["operations"].Items
	for _, field := range []string{"says", "on_camera"} {
		if item.Properties[field] == nil || !slices.Contains(item.Required, field) {
			t.Fatalf("the assistant is not made to answer %s", field)
		}
	}
	if !strings.Contains(assistSystem, "never answer a request for someone speaking with a silent scene") {
		t.Fatal("the assistant is not told to write the words")
	}
}
