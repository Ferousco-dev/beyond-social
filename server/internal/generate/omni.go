package generate

import (
	"context"
	"fmt"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// Seedance 2.5 and HappyWan on KIE share one shape: a first frame or
// reference pictures, never both, a prompt that holds every planned cut, and
// sound that can be switched off. Fields from docs.kie.ai, 16 Dec 2026.
const (
	ModelSeedance = "bytedance/seedance-2-5"
	ModelHappyWan = "happywan/video"

	seedanceMinSeconds = 4
)

type omniModel struct {
	model      string
	resolution string
	soundField string
	taskField  string
}

var omniModels = map[string]omniModel{
	EngineSeedance: {model: ModelSeedance, resolution: "1080p", soundField: "generate_audio", taskField: "omni_reference_task_type"},
	EngineHappyWan: {model: ModelHappyWan, resolution: "1080P", soundField: "audio", taskField: "reference_task_type"},
}

// fits says whether the model can make a clip this long.
func fits(engine string, req Request) bool {
	return engine != EngineSeedance || req.TotalSeconds() >= seedanceMinSeconds
}

// buildOmni makes the task for a Seedance 2.5 or HappyWan clip. A picture the
// person attached, or a still drawn for a clip on its own, opens the clip; a
// long video's sheet goes in as reference pictures so every part keeps the
// same person and place.
func (b Builder) buildOmni(ctx context.Context, job jobs.Job, req Request) (transform.Prepared, error) {
	m := omniModels[req.Engine]
	refs, err := b.references(ctx, job, req)
	if err != nil {
		return transform.Prepared{}, err
	}
	input := map[string]any{
		"duration":     req.TotalSeconds(),
		"resolution":   m.resolution,
		m.soundField:   req.Sound,
		"aspect_ratio": ratioOf(req),
	}
	var lead string
	opens := refs.FirstFrame != ""
	switch {
	case opens:
		input["first_frame_url"] = refs.FirstFrame
		input["aspect_ratio"] = "adaptive"
	case refs.keepsPerson():
		input["reference_image_urls"] = []string{refs.Sheet.Scene, refs.Sheet.Portrait}
		input[m.taskField] = "reference"
		lead = "The first picture shows who is on camera and where, and the second is a close-up of that person. Keep that person, their clothes and the place exactly the same in every shot."
	case refs.Sheet.Scene != "":
		input["reference_image_urls"] = []string{refs.Sheet.Scene}
		input[m.taskField] = "reference"
		lead = "The picture shows who is on camera and where. Keep that person, their clothes and the place exactly the same in every shot."
	}
	var prompt strings.Builder
	if lead != "" {
		prompt.WriteString(lead + "\n")
	}
	if len(req.Scenes) == 1 {
		prompt.WriteString(b.directShot(ctx, req.Scenes[0].Prompt, req.Scenes[0].Seconds, opens, MaxSingleRunes))
	} else {
		for i, s := range req.Scenes {
			fmt.Fprintf(&prompt, "Shot %d, %d seconds: %s\n", i+1, s.Seconds, b.directShot(ctx, s.Prompt, s.Seconds, opens, MaxShotRunes))
		}
	}
	input["prompt"] = strings.TrimSpace(prompt.String())
	return transform.Prepared{Model: m.model, Input: input}, nil
}
