package credits

import (
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
)

func TestAClipWithSoundIsPricedAsItsOwnAction(t *testing.T) {
	if got := VideoAction(false, generate.EngineKling3); got != "video_generate_second" {
		t.Fatalf("silent clip priced as %q", got)
	}
	if got := VideoAction(true, generate.EngineKling3); got != "video_generate_sound_second" {
		t.Fatalf("clip with sound priced as %q", got)
	}
}

func TestAKling4ClipIsPricedAsItsOwnActionWithOrWithoutSound(t *testing.T) {
	for _, sound := range []bool{false, true} {
		if got := VideoAction(sound, generate.EngineKling4); got != "video_generate_k4_second" {
			t.Fatalf("Kling 4.0 clip (sound %v) priced as %q", sound, got)
		}
	}
}
