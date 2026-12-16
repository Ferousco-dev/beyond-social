package generate

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestATalkingPartGetsAFaceEvenWithHeroPhotosSwitchedOff(t *testing.T) {
	tasks := &heroTasks{}
	h := &HeroPhotos{Tasks: tasks, Enabled: func(context.Context) bool { return false }, PollEvery: time.Millisecond, Wait: time.Second}
	if sheet, _ := h.Sheet(context.Background(), "u1", "Ada in her bakery", "9:16", true); sheet != (Sheet{}) {
		t.Fatal("scene clips still follow the admin switch")
	}
	var url string
	for range 200 {
		got, err := h.Face(context.Background(), "u1", "Ada in her bakery", "9:16")
		if errors.Is(err, ErrHeroDrawing) {
			time.Sleep(time.Millisecond)
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		url = got
		break
	}
	if url != "https://kie.example/hero-1.jpg" || tasks.created.Load() != 2 {
		t.Fatalf("face = %q after %d drawings", url, tasks.created.Load())
	}
}
