package credits

import (
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
)

func TestAMusicRequestIsChargedOnceAsAIMusic(t *testing.T) {
	action, units, err := (&JobBiller{}).quantity(jobs.Job{Type: kietools.JobMusic, Input: map[string]any{"style": "calm", "seconds": float64(200)}})
	if err != nil || action != ActionAIMusic || units != 1 {
		t.Fatalf("%q %d %v", action, units, err)
	}
	if _, _, err := (&JobBiller{}).quantity(jobs.Job{Type: kietools.JobMusic, Input: map[string]any{"style": "calm"}}); err == nil {
		t.Fatal("a music job with no length was priced")
	}
}
