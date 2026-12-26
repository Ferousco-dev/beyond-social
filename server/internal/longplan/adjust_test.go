package longplan

import (
	"context"
	"errors"
	"strings"
	"testing"
)

func twoLines() []Line {
	return []Line{
		{Shows: "She stands by the sofa", Says: "Come in.", Seconds: 4, Picture: "Living room"},
		{Shows: "The camera moves along the counter", Says: "", Seconds: 4, Picture: "Kitchen"},
	}
}

const adjusted = `{"parts":[
	{"shows":"She points at the window","says":"Look at this light.","on_camera":true,"cuts":[{"shows":"a","seconds":2},{"shows":"b","seconds":2}]},
	{"shows":"The camera moves along the counter","says":"New words here.","on_camera":false,"cuts":[]}]}`

func TestAnEditIsToldToTheModelWithEveryLine(t *testing.T) {
	model := &stubModel{reply: adjusted}
	parts, err := New(model).Adjust(context.Background(), Adjustment{Lines: twoLines(), Line: 1, Edited: EditedWords})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"the words of line 1", "Come in.", "Living room", "Kitchen"} {
		if !strings.Contains(model.user, want) {
			t.Fatalf("the model was not told %q: %s", want, model.user)
		}
	}
	if parts[0].Shows != "She points at the window" || len(parts[0].Cuts) != 0 {
		t.Fatalf("the edited line was not adjusted into one take: %+v", parts[0])
	}
}

func TestALineLeftSilentStaysSilent(t *testing.T) {
	parts, err := New(&stubModel{reply: adjusted}).Adjust(context.Background(), Adjustment{Lines: twoLines(), Line: 1, Edited: EditedShot})
	if err != nil {
		t.Fatal(err)
	}
	if parts[1].Says != "" || parts[1].Talk {
		t.Fatalf("words were put on a silent line: %+v", parts[1])
	}
}

func TestThePersonsOwnFootageKeepsItsShots(t *testing.T) {
	parts, err := New(&stubModel{reply: adjusted}).Adjust(context.Background(), Adjustment{Lines: twoLines(), Line: 1, Edited: EditedWords, Tour: true})
	if err != nil {
		t.Fatal(err)
	}
	if parts[0].Shows != "She stands by the sofa" {
		t.Fatalf("real footage was described again: %+v", parts[0])
	}
}

func TestAnEditThatIsNotOnALineIsRefused(t *testing.T) {
	for name, in := range map[string]Adjustment{
		"no lines":     {Edited: EditedRemoved},
		"past the end": {Lines: twoLines(), Line: 3, Edited: EditedWords},
		"no line":      {Lines: twoLines(), Edited: EditedWords},
		"unknown edit": {Lines: twoLines(), Line: 1, Edited: "delete everything"},
		"endless":      {Lines: []Line{{Says: strings.Repeat("a", maxSaysRunes+1), Seconds: 4}}, Line: 1, Edited: EditedWords},
	} {
		if _, err := New(&stubModel{reply: adjusted}).Adjust(context.Background(), in); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s gave %v, want ErrInvalid", name, err)
		}
	}
}
