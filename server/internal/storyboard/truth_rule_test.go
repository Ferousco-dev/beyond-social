package storyboard

import (
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/truth"
)

func TestPromptsForbidInventedPromisesAndTimes(t *testing.T) {
	if !strings.Contains(system, truth.Rule) {
		t.Fatal("system may let the model invent promises: it must carry truth.Rule")
	}
}
