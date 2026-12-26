package moves

import (
	"errors"
	"slices"
	"testing"
)

func still(frames int) Track {
	t := Track{Width: 576, Height: 1024, FPS: 12}
	for range frames {
		t.Frames = append(t.Frames, slices.Repeat([]int{500}, 2*Points))
	}
	return t
}

func TestOnlyAReadingOfAPersonIsDrawn(t *testing.T) {
	if err := still(120).Check(); err != nil {
		t.Fatal(err)
	}
	for name, change := range map[string]func(*Track){
		"too short":        func(t *Track) { t.Frames = t.Frames[:12] },
		"too long":         func(t *Track) { t.Frames = slices.Repeat(t.Frames, 20) },
		"no shape":         func(t *Track) { t.Width = 0 },
		"huge shape":       func(t *Track) { t.Height = 1 << 30 },
		"no rate":          func(t *Track) { t.FPS = 0 },
		"a point missing":  func(t *Track) { t.Frames[3] = t.Frames[3][:100] },
		"outside the edge": func(t *Track) { t.Frames[3] = slices.Repeat([]int{Scale + 1}, 2*Points) },
	} {
		track := still(120)
		change(&track)
		if err := track.Check(); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s was accepted: %v", name, err)
		}
	}
	empty := still(120)
	for i := 10; i < 120; i++ {
		empty.Frames[i] = nil
	}
	if err := empty.Check(); !errors.Is(err, ErrNobody) {
		t.Errorf("a video with nobody in it: %v", err)
	}
}

func TestEveryShapeFitsTheVideoModel(t *testing.T) {
	for _, shape := range [][2]int{{576, 1024}, {1920, 1080}, {1080, 1080}, {100, 4000}, {4000, 100}} {
		w, h := Track{Width: shape[0], Height: shape[1]}.Size()
		if w%16 != 0 || h%16 != 0 || w*h < 409600 || w*h > 927408 {
			t.Errorf("%v is drawn at %dx%d", shape, w, h)
		}
	}
}

func TestTheFigureMovesSmoothlyButNotAcrossACut(t *testing.T) {
	track := still(2)
	track.Frames[1] = slices.Repeat([]int{600}, 2*Points)
	if got := track.at(0.5)[0].x; got != 550 {
		t.Errorf("halfway between two readings it is at %.0f", got)
	}
	track.Frames[1] = slices.Repeat([]int{900}, 2*Points)
	if got := track.at(0.5)[0].x; got != 500 {
		t.Errorf("a cut in the video dragged it to %.0f", got)
	}
}
