package generate

import (
	"context"
	"errors"
	"log/slog"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"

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
	// Hero draws the hidden still a clip follows: the person and place of a
	// long video's look, or the opening of a clip with no picture. Optional,
	// and it returns nothing while an admin has them turned off.
	Hero HeroMaker
	// avoid is what the check found wrong with this job's first clip, set
	// while a remake is being built.
	avoid []string
	// shared is the look and light every shot of this video carries.
	shared string
	// light is the one light source every shot of this video is lit by.
	light string
}

// mode is Kling's higher quality tier. The standard tier is cheaper but looks noticeably more synthetic.
const mode = "pro"

// Build implements transform.Builder.
func (b Builder) Build(ctx context.Context, job jobs.Job) (transform.Prepared, error) {
	// Workers carry no signed-in user, so the job names who the direction is for.
	ctx = gemini.TagJob(ctx, "video_direction", job.UserID, job.ID)
	b.avoid = transform.RemakeProblems(job)
	req, err := ParseArgs(job.Input)
	if err != nil {
		return transform.Prepared{}, &transform.UserError{Message: "That video request was not valid. Please try again."}
	}
	b.shared, b.light = sharedLook(req), lightFor(req)
	switch req.Engine {
	case EngineKling4:
		return b.buildKling4(ctx, job, req)
	case EngineSeedance, EngineHappyWan:
		return b.buildOmni(ctx, job, req)
	}
	refs, err := b.references(ctx, job, req)
	if err != nil {
		return transform.Prepared{}, err
	}
	input := map[string]any{
		"sound":    req.Sound,
		"mode":     mode,
		"duration": strconv.Itoa(req.TotalSeconds()),
	}
	opens := refs.FirstFrame != ""
	keep := refs.keepsPerson()
	shot := func(s Scene, cap int) string {
		if !keep {
			return b.directShot(ctx, s.Prompt, s.Seconds, opens, cap)
		}
		return b.castShot(ctx, s.Prompt, s.Seconds, cap-personTagCost) + " " + PersonTag
	}
	if len(req.Scenes) == 1 {
		input["multi_shots"] = false
		input["prompt"] = shot(req.Scenes[0], MaxSingleRunes)
	} else {
		shots := make([]map[string]any, len(req.Scenes))
		for i, s := range req.Scenes {
			shots[i] = map[string]any{"prompt": shot(s, MaxShotRunes), "duration": s.Seconds}
		}
		input["multi_shots"] = true
		input["multi_prompt"] = shots
	}
	if keep {
		input["kling_elements"] = []map[string]any{{
			"name":               PersonElement,
			"description":        "the person on camera and the place, the same in every shot",
			"element_input_urls": []string{refs.Sheet.Portrait, refs.Sheet.Scene},
		}}
	}
	if opens {
		// With a picture the clip follows its shape, so no aspect ratio is sent.
		input["image_urls"] = []string{refs.FirstFrame}
	} else {
		input["aspect_ratio"] = ratioOf(req)
	}
	return transform.Prepared{Model: Model, Input: input}, nil
}

// PersonElement names the person a long video keeps. Kling counts each
// @element in a prompt as 37 characters.
const (
	PersonElement  = "person"
	PersonTag      = "@" + PersonElement
	personTagCost  = 40
	maxStillPrompt = MaxLookRunes
)

// References are the pictures a clip follows: a first frame it opens on, and
// a sheet that keeps the person of a long video the same in every part.
type References struct {
	FirstFrame string
	Sheet      Sheet
}

func (r References) keepsPerson() bool {
	return r.Sheet.Scene != "" && r.Sheet.Portrait != ""
}

// references finds what a clip follows. A picture the person attached comes
// first. Otherwise a long video's look is drawn once and every part keeps its
// person, and a clip on its own opens on a still drawn from its first shot
// and checked before any video is made. A still still being drawn asks for
// the clip to be prepared again shortly; one that cannot be drawn leaves the
// clip to be made from words alone.
func (b Builder) references(ctx context.Context, job jobs.Job, req Request) (References, error) {
	if req.ImageMediaID != "" {
		url, err := b.picture(ctx, job.UserID, req.ImageMediaID)
		if err != nil {
			return References{}, err
		}
		return References{FirstFrame: url}, nil
	}
	if b.Hero == nil {
		return References{}, nil
	}
	look, own := req.Look, false
	if look == "" {
		scene := SceneText(req.Scenes[0].Prompt)
		if scene == "" {
			scene = req.Scenes[0].Prompt
		}
		look, own = clipRunes(scene, maxStillPrompt), true
	}
	sheet, err := b.Hero.Sheet(ctx, job.UserID, look, ratioOf(req), !own)
	if errors.Is(err, ErrHeroDrawing) {
		return References{}, transform.ErrNotReady
	}
	if err != nil {
		slog.Warn("hidden still failed, making the clip from words alone", "job_id", job.ID, "error", err)
		return References{}, nil
	}
	if own {
		return References{FirstFrame: sheet.Scene}, nil
	}
	return References{Sheet: sheet}, nil
}

func clipRunes(text string, n int) string {
	text = strings.TrimSpace(text)
	if utf8.RuneCountInString(text) <= n {
		return text
	}
	return strings.TrimSpace(string([]rune(text)[:n]))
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
