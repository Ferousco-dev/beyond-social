package generate

import (
	"context"
	"fmt"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// ModelKling4 is Kling 4.0 on KIE. Its reference endpoint also makes video
// from text alone, always with sound, and keeps people and places from
// reference pictures named @image_1 and so on in the prompt.
const ModelKling4 = "kling-4.0/reference-to-video"

// kling4Resolution matches the "pro" tier Kling 3.0 clips are made in.
const kling4Resolution = "1080p"

// buildKling4 makes the task for a Kling 4.0 clip. It has no shot list of its
// own, so the planned cuts are written into one prompt in order. A picture
// the person attached, or a still drawn for a clip on its own, is a reference
// to open on; a long video's sheet keeps every part on the same person and place.
func (b Builder) buildKling4(ctx context.Context, job jobs.Job, req Request) (transform.Prepared, error) {
	refs, err := b.references(ctx, job, req)
	if err != nil {
		return transform.Prepared{}, err
	}
	var images []string
	var lead string
	switch {
	case refs.FirstFrame != "":
		images, lead = []string{refs.FirstFrame}, "Open on the scene in @image_1 and keep its people, product and place the same throughout."
	case refs.Sheet.Scene != "" && refs.Sheet.Portrait != "":
		images, lead = []string{refs.Sheet.Scene, refs.Sheet.Portrait}, "@image_1 shows who is on camera and where, and @image_2 is a close-up of that person. Keep that person, their clothes and the place exactly the same in every shot."
	case refs.Sheet.Scene != "":
		images, lead = []string{refs.Sheet.Scene}, "@image_1 shows who is on camera and where. Keep that person, their clothes and the place exactly the same in every shot."
	}
	// Only a first frame opens the clip; a sheet is a reference the director
	// must not treat as the opening.
	opensOnPicture := refs.FirstFrame != ""
	var prompt strings.Builder
	if lead != "" {
		prompt.WriteString(lead + "\n")
	}
	if !req.Sound {
		// Kling 4.0 always makes sound. A clip asked for silent, such as a
		// long video's part under one voiceover, keeps it to room tone.
		prompt.WriteString("No one speaks and there is no music: only quiet, natural room sound.\n")
	}
	if len(req.Scenes) == 1 {
		prompt.WriteString(b.directShot(ctx, req.Scenes[0].Prompt, req.Scenes[0].Seconds, opensOnPicture, MaxSingleRunes))
	} else {
		for i, s := range req.Scenes {
			fmt.Fprintf(&prompt, "Shot %d, %d seconds: %s\n", i+1, s.Seconds, b.directShot(ctx, s.Prompt, s.Seconds, opensOnPicture, MaxShotRunes))
		}
	}
	input := map[string]any{
		"prompt":     strings.TrimSpace(prompt.String()),
		"duration":   req.TotalSeconds(),
		"resolution": kling4Resolution,
	}
	if len(images) > 0 {
		input["image_urls"] = images
	}
	if opensOnPicture {
		input["aspect_ratio"] = "auto"
	} else {
		input["aspect_ratio"] = ratioOf(req)
	}
	return transform.Prepared{Model: ModelKling4, Input: input}, nil
}

func ratioOf(req Request) string {
	if req.AspectRatio != "" {
		return req.AspectRatio
	}
	return "9:16"
}
