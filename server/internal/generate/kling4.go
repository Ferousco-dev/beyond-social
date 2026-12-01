package generate

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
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
// the person attached is a reference to open on; without one, a hero photo of
// the look (when an admin turned them on) keeps every part of a long video on
// the same person and place.
func (b Builder) buildKling4(ctx context.Context, job jobs.Job, req Request) (transform.Prepared, error) {
	var reference, lead string
	switch {
	case req.ImageMediaID != "":
		url, err := b.picture(ctx, job.UserID, req.ImageMediaID)
		if err != nil {
			return transform.Prepared{}, err
		}
		reference, lead = url, "Open on the scene in @image_1 and keep its people, product and place the same throughout."
	case req.Look != "" && b.Hero != nil:
		url, err := b.Hero.Hero(ctx, job.UserID, req.Look, ratioOf(req))
		if errors.Is(err, ErrHeroDrawing) {
			return transform.Prepared{}, transform.ErrNotReady
		}
		if err != nil {
			slog.Warn("hero photo failed, making the clip from words alone", "job_id", job.ID, "error", err)
		} else if url != "" {
			reference, lead = url, "@image_1 shows who is on camera and where. Keep that person, their clothes and the place exactly the same in every shot."
		}
	}
	hasPicture := reference != ""
	// Only an attached picture opens the clip; a hero photo is a reference
	// the director must not treat as the first frame.
	opensOnPicture := req.ImageMediaID != ""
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
	if hasPicture {
		input["image_urls"] = []string{reference}
	}
	if req.ImageMediaID != "" {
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
