package generate

import (
	"context"
	"errors"
	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"strconv"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// Pictures go to KIE as files it hosts, the same way transformations send video.
type Uploader interface {
	Upload(ctx context.Context, fileName, mimeType string, data []byte) (string, error)
}

// Pictures reads a picture the user attached, refusing anyone else's.
type Pictures interface {
	Load(ctx context.Context, userID, id string, max int64) ([]byte, string, error)
}

// Builder turns a stored request into a Kling 3.0 task.
type Builder struct {
	Pictures Pictures
	Uploader Uploader
	// Director rewrites each shot's brief into a realistic shot description. Optional:
	// without it, or when it fails, a fixed realism treatment is applied instead.
	Director Director
	// Hero draws one photo of a long video's look for Kling 4.0 to follow.
	// Optional, and it returns no photo while an admin has them turned off.
	Hero HeroMaker
}

// mode is Kling's higher quality tier. The standard tier is cheaper but looks noticeably more synthetic.
const mode = "pro"

// Build implements transform.Builder.
func (b Builder) Build(ctx context.Context, job jobs.Job) (transform.Prepared, error) {
	// Workers carry no signed-in user, so the job names who the direction is for.
	ctx = gemini.TagJob(ctx, "video_direction", job.UserID, job.ID)
	req, err := ParseArgs(job.Input)
	if err != nil {
		return transform.Prepared{}, &transform.UserError{Message: "That video request was not valid. Please try again."}
	}
	if req.Engine == EngineKling4 {
		return b.buildKling4(ctx, job, req)
	}
	input := map[string]any{
		"sound":    req.Sound,
		"mode":     mode,
		"duration": strconv.Itoa(req.TotalSeconds()),
	}
	if len(req.Scenes) == 1 {
		input["multi_shots"] = false
		input["prompt"] = b.directShot(ctx, req.Scenes[0].Prompt, req.Scenes[0].Seconds, req.ImageMediaID != "", MaxSingleRunes)
	} else {
		shots := make([]map[string]any, len(req.Scenes))
		for i, s := range req.Scenes {
			shots[i] = map[string]any{"prompt": b.directShot(ctx, s.Prompt, s.Seconds, req.ImageMediaID != "", MaxShotRunes), "duration": s.Seconds}
		}
		input["multi_shots"] = true
		input["multi_prompt"] = shots
	}
	if req.ImageMediaID != "" {
		url, err := b.picture(ctx, job.UserID, req.ImageMediaID)
		if err != nil {
			return transform.Prepared{}, err
		}
		// With a picture the clip follows its shape, so no aspect ratio is sent.
		input["image_urls"] = []string{url}
	} else {
		ratio := req.AspectRatio
		if ratio == "" {
			ratio = "9:16" // social video is vertical by default
		}
		input["aspect_ratio"] = ratio
	}
	return transform.Prepared{Model: Model, Input: input}, nil
}

// picture uploads the person's attached picture, wording a picture that cannot
// be used for them.
func (b Builder) picture(ctx context.Context, userID, id string) (string, error) {
	url, err := b.uploadPicture(ctx, userID, id)
	if errors.Is(err, media.ErrNotFound) || errors.Is(err, media.ErrNotUploaded) || errors.Is(err, media.ErrTooLarge) || errors.Is(err, media.ErrUnsupported) {
		return "", &transform.UserError{Message: "That picture could not be used. Attach it again."}
	}
	return url, err
}

func (b Builder) uploadPicture(ctx context.Context, userID, id string) (string, error) {
	data, mime, err := b.Pictures.Load(ctx, userID, id, kie.MaxInputBytes)
	if err != nil {
		return "", err
	}
	return b.Uploader.Upload(ctx, id+extension(mime), mime, data)
}

func extension(mime string) string {
	switch mime {
	case "image/png":
		return ".png"
	case "image/webp":
		return ".webp"
	}
	return ".jpg"
}
