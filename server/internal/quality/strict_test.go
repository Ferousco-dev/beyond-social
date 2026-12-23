package quality

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

type byURL map[string][]byte

func (f byURL) Fetch(_ context.Context, url string, _ int64) ([]byte, error) {
	data, ok := f[url]
	if !ok {
		return nil, errors.New("gone")
	}
	return data, nil
}

func TestAClipOfASavedCastIsComparedWithTheirPhoto(t *testing.T) {
	m := &model{}
	c := Checker{Model: m, Fetcher: byURL{"https://kie/out.mp4": mp4, "https://kie/face.jpg": jpeg}, Face: func(context.Context, jobs.Job) string { return "https://kie/face.jpg" }}
	if _, err := c.Check(context.Background(), jobs.Job{}, "https://kie/out.mp4"); err != nil {
		t.Fatal(err)
	}
	if len(m.media) != 2 || m.media[0].MIME != "video/mp4" || m.media[1].MIME != "image/jpeg" {
		t.Fatalf("the model gets the clip, then the photo of who it must show: %+v", m.media)
	}
	if !strings.Contains(m.user, "photo of the person") {
		t.Fatalf("the model is not told what the photo is: %q", m.user)
	}
}

func TestAPhotoThatCannotBeReadStillChecksTheClip(t *testing.T) {
	for name, files := range map[string]byURL{"gone": {"https://kie/out.mp4": mp4}, "not a picture": {"https://kie/out.mp4": mp4, "https://kie/face.jpg": []byte("<html>")}} {
		m := &model{}
		c := Checker{Model: m, Fetcher: files, Face: func(context.Context, jobs.Job) string { return "https://kie/face.jpg" }}
		if _, err := c.Check(context.Background(), jobs.Job{}, "https://kie/out.mp4"); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if len(m.media) != 1 || strings.Contains(m.user, "photo of the person") {
			t.Fatalf("%s: the clip is checked on its own: %+v %q", name, m.media, m.user)
		}
	}
}

func TestDoubtNoLongerPassesAClip(t *testing.T) {
	for name, rules := range map[string]string{"clip": system, "talking": talkSystem} {
		if strings.Contains(rules, "When in doubt") {
			t.Errorf("the %s check still lets a doubtful clip through", name)
		}
		if !strings.Contains(rules, "different person") || !strings.Contains(rules, "name the second") {
			t.Errorf("the %s check must catch a changed face and ask for the second a fault happens", name)
		}
	}
}

func TestAVeryLowScoreWithANamedFaultIsBroken(t *testing.T) {
	low, err := Decode([]byte(`{"has_problems":false,"score":3,"problems":["the face changes at 4 s"]}`))
	if err != nil || !low.Broken {
		t.Fatalf("a clip scored 3 with a named fault was passed: %+v %v", low, err)
	}
	silent, _ := Decode([]byte(`{"has_problems":false,"score":3,"problems":[]}`))
	if silent.Broken {
		t.Fatal("a low score that names nothing never costs a remake")
	}
	fine, _ := Decode([]byte(`{"has_problems":false,"score":7,"problems":["a little soft"]}`))
	if fine.Broken {
		t.Fatal("a good score with a note is not broken")
	}
}
