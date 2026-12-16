package kietools

import (
	"context"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

func TestMusicIsAlwaysInstrumentalAndAsLongAsTheVideo(t *testing.T) {
	p, err := Builder{}.BuildMusic(context.Background(), jobs.Job{Input: map[string]any{"style": "calm piano", "seconds": float64(48)}})
	if err != nil {
		t.Fatal(err)
	}
	if p.Model != ModelMusic || p.Input["instrumental"] != true || p.Input["custom_mode"] != true || p.Input["duration"] != 48 || p.Input["style"] != "calm piano" || p.Input["model"] != musicVersion {
		t.Fatalf("%+v", p)
	}
}

func TestMusicRequestsOutsideWhatKIECanMakeAreRefused(t *testing.T) {
	for _, args := range []map[string]any{
		{"style": "calm", "seconds": float64(9)},
		{"style": "calm", "seconds": float64(361)},
		{"style": "calm", "seconds": 30.5},
		{"style": "", "seconds": float64(30)},
		{"style": "calm", "seconds": float64(30), "lyrics": "la la"},
	} {
		if _, err := ParseMusic(args); err == nil {
			t.Errorf("accepted %v", args)
		}
	}
}
