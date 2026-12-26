package longplan

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"google.golang.org/genai"
)

type stubModel struct {
	reply string
	user  string
}

func (s *stubModel) GenerateJSON(_ context.Context, _, user string, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	s.user = user
	return []byte(s.reply), gemini.Usage{}, nil
}

func TestEachPartSaysWhetherThePersonTalksToCamera(t *testing.T) {
	model := &stubModel{reply: `{"parts":[
		{"shows":"She smiles at the camera in her bakery","says":"Hi, I'm Ada and I bake bread every morning.","on_camera":true},
		{"shows":"Close-up of dough being folded","says":"We use flour from a farm down the road.","on_camera":false},
		{"shows":"Loaves coming out of the oven","says":"","on_camera":false}]}`}
	parts, err := New(model).Plan(context.Background(), Input{Setting: "A small bakery", Story: "Ada shows how she bakes.", Seconds: []int{10, 10, 10}})
	if err != nil {
		t.Fatal(err)
	}
	if len(parts) != 3 || !parts[0].Talk || parts[1].Talk || parts[2].Talk {
		t.Fatalf("talking flags wrong: %+v", parts)
	}
	if parts[1].Says == "" || parts[2].Says != "" {
		t.Fatalf("words wrong: %+v", parts)
	}
	if !strings.Contains(model.user, "A small bakery") || !strings.Contains(model.user, "10, 10, 10") {
		t.Fatalf("the model was not told the setting and part lengths: %s", model.user)
	}
}

func TestAPartWithNoWordsCannotBeATalkingPart(t *testing.T) {
	model := &stubModel{reply: `{"parts":[{"shows":"A wide shot of the shop","says":"  ","on_camera":true}]}`}
	parts, err := New(model).Plan(context.Background(), Input{Story: "x", Seconds: []int{10}})
	if err != nil {
		t.Fatal(err)
	}
	if parts[0].Talk {
		t.Fatal("a silent part was sent to lip sync")
	}
}

func TestTooManyWordsForAPartAreRefused(t *testing.T) {
	long := strings.Repeat("word ", 60)
	model := &stubModel{reply: `{"parts":[{"shows":"x","says":"` + long + `","on_camera":true}]}`}
	if _, err := New(model).Plan(context.Background(), Input{Story: "x", Seconds: []int{10}}); !errors.Is(err, ErrBadPlan) {
		t.Fatalf("err = %v, want ErrBadPlan: 60 words cannot be said in 10 seconds", err)
	}
}

func TestAPlanWithTheWrongNumberOfPartsIsRefused(t *testing.T) {
	model := &stubModel{reply: `{"parts":[{"shows":"x","says":"","on_camera":false}]}`}
	if _, err := New(model).Plan(context.Background(), Input{Story: "x", Seconds: []int{10, 10}}); !errors.Is(err, ErrBadPlan) {
		t.Fatalf("err = %v, want ErrBadPlan", err)
	}
}

func TestAPartSeenOverPicturesIsCutIntoShortShots(t *testing.T) {
	model := &stubModel{reply: `{"parts":[
		{"shows":"She talks to the camera","says":"Hi, I'm Ada.","on_camera":true,"cuts":[{"shows":"Her face","seconds":5},{"shows":"Her hands","seconds":5}]},
		{"shows":"Bread being made","says":"","on_camera":false,"cuts":[
			{"shows":"Hands fold the dough on a floured table","seconds":9},
			{"shows":"The loaf slides into the oven","seconds":1},
			{"shows":"Steam rises from a torn crust","seconds":4}]},
		{"shows":"The shop front","says":"","on_camera":false,"cuts":[{"shows":"The shop front at dawn","seconds":12}]}]}`}
	parts, err := New(model).Plan(context.Background(), Input{Story: "Ada bakes.", Seconds: []int{10, 12, 12}})
	if err != nil {
		t.Fatal(err)
	}
	if len(parts[0].Cuts) != 0 {
		t.Fatalf("a part said to the camera is one take for lip sync, got cuts %+v", parts[0].Cuts)
	}
	total := 0
	for _, cut := range parts[1].Cuts {
		total += cut.Seconds
		if cut.Seconds < 2 || cut.Seconds > 5 || cut.Shows == "" {
			t.Fatalf("a cut runs 2 to 5 seconds and shows something, got %+v", cut)
		}
	}
	if len(parts[1].Cuts) != 3 || total != 12 {
		t.Fatalf("want 3 cuts adding up to 12s, got %+v", parts[1].Cuts)
	}
	if len(parts[2].Cuts) != 0 {
		t.Fatalf("one shot cannot be cut; the part is one take, got %+v", parts[2].Cuts)
	}
	if !strings.Contains(system, "2 to 5 seconds") {
		t.Fatal("the model is not asked for cuts of 2 to 5 seconds")
	}
}

type systemStub struct {
	stubModel
	system string
}

func (s *systemStub) GenerateJSON(ctx context.Context, system, user string, schema *genai.Schema) ([]byte, gemini.Usage, error) {
	s.system = system
	return s.stubModel.GenerateJSON(ctx, system, user, schema)
}

func TestATourIsSpokenByThePresenterOverTheirOwnFootageRoomByRoom(t *testing.T) {
	model := &systemStub{stubModel: stubModel{reply: `{"parts":[
		{"shows":"","says":"Welcome in. Look at this hallway.","on_camera":false},
		{"shows":"The kitchen","says":"","on_camera":true}]}`}}
	parts, err := New(model).Plan(context.Background(), Input{
		Setting: "Warm and friendly", Story: "Come and see this home.", Seconds: []int{10, 10},
		Tour: true, Rooms: []string{"Front door and hallway", "Kitchen with an island"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !parts[0].Talk || parts[1].Talk {
		t.Fatalf("every spoken part of a tour is said by the presenter, a silent one is not: %+v", parts)
	}
	if parts[0].Shows == "" {
		t.Fatal("a tour part with no note of what it shows was refused or left empty")
	}
	if !strings.Contains(model.user, "Part 1 shows: Front door and hallway") || !strings.Contains(model.user, "Part 2 shows: Kitchen with an island") {
		t.Fatalf("the model was not told what each part of the footage shows: %s", model.user)
	}
	if !strings.Contains(model.system, "their own video") {
		t.Fatalf("the model was not told this is a tour: %s", model.system)
	}
}

func TestRoomsMustMatchThePartsAndStayShort(t *testing.T) {
	model := &stubModel{reply: `{"parts":[{"shows":"x","says":"Hi","on_camera":true}]}`}
	for name, in := range map[string]Input{
		"wrong count": {Story: "x", Seconds: []int{10}, Tour: true, Rooms: []string{"a", "b"}},
		"too long":    {Story: "x", Seconds: []int{10}, Tour: true, Rooms: []string{strings.Repeat("r", MaxRoomRunes+1)}},
	} {
		if _, err := New(model).Plan(context.Background(), in); !errors.Is(err, ErrInvalid) {
			t.Fatalf("%s: err = %v, want ErrInvalid", name, err)
		}
	}
}

func TestAPartSaidToCameraHoldsFewerWordsThanOneHeardOverPictures(t *testing.T) {
	words := strings.TrimSpace(strings.Repeat("word ", 36))
	over := &stubModel{reply: `{"parts":[{"shows":"The kitchen","says":"` + words + `","on_camera":false}]}`}
	if _, err := New(over).Plan(context.Background(), Input{Story: "x", Seconds: []int{15}}); err != nil {
		t.Fatalf("36 words heard over pictures fit 15 seconds: %v", err)
	}
	for name, in := range map[string]Input{
		"on camera": {Story: "x", Seconds: []int{15}},
		"tour":      {Story: "x", Seconds: []int{15}, Tour: true},
	} {
		onCamera := &stubModel{reply: `{"parts":[{"shows":"She talks in the kitchen","says":"` + words + `","on_camera":true}]}`}
		if _, err := New(onCamera).Plan(context.Background(), in); !errors.Is(err, ErrBadPlan) {
			t.Fatalf("%s: 36 words said to camera in 15 seconds rush the lips, err = %v", name, err)
		}
	}
	for name, prompt := range map[string]string{"plan": system, "tour": tourSystem} {
		if !strings.Contains(prompt, "2 words for every second") {
			t.Errorf("the %s writer is not told to pace words to camera at 2 a second", name)
		}
	}
}

func TestAPlanOverThreeMinutesIsRefusedBeforeTheModelIsAsked(t *testing.T) {
	seconds := make([]int, MaxSeconds/MaxPartSeconds+1)
	for i := range seconds {
		seconds[i] = MaxPartSeconds
	}
	if _, err := (&Planner{}).Plan(context.Background(), Input{Story: "A tour", Seconds: seconds}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("a plan of %d seconds gave %v, want ErrInvalid", MaxPartSeconds*len(seconds), err)
	}
}

func TestAChangeRewritesTheWordsRoomByRoom(t *testing.T) {
	model := &systemStub{stubModel: stubModel{reply: `{"parts":[{"shows":"Ada","says":"Come in.","on_camera":true},{"shows":"The kitchen","says":"Morning sun.","on_camera":true}]}`}}
	in := Input{Story: "Come in, everyone.\nThe kitchen gets the morning sun.", Seconds: []int{5, 5}, Rooms: []string{"Ada", "Kitchen"}, Change: "make it shorter"}
	if _, err := New(model).Plan(context.Background(), in); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(model.user, "Part 2 shows: Kitchen") || !strings.Contains(model.user, "make it shorter") || !strings.Contains(model.system, "Keep every fact") || !strings.Contains(model.system, "Never talk about one room over a picture of another") {
		t.Fatalf("the model was not told the rooms and the change: %s\n%s", model.system, model.user)
	}
	in.Change = strings.Repeat("a", MaxChangeRunes+1)
	if _, err := New(model).Plan(context.Background(), in); !errors.Is(err, ErrInvalid) {
		t.Fatalf("an endless change gave %v, want ErrInvalid", err)
	}
}
