package autofill

import (
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/speech"
	"github.com/Ferousco-dev/beyond-social/server/internal/truth"
)

func TestPromptsForbidInventedPromisesAndTimes(t *testing.T) {
	for name, prompt := range map[string]string{"system": system, "captionSystem": captionSystem} {
		if !strings.Contains(prompt, truth.Rule) {
			t.Fatalf("%s may let the model invent promises: it must carry truth.Rule", name)
		}
	}
}

func TestTheScriptIsWrittenTheWayPeopleTalk(t *testing.T) {
	if !strings.Contains(system, speech.Rule) {
		t.Fatal("the script writer must carry speech.Rule")
	}
}
