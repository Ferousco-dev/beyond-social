package generate

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"log/slog"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/Ferousco-dev/beyond-social/server/internal/mediatime"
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
	// Level brings a person's voice sample to one steady speech loudness
	// before a model copies it. Optional: without it, or when it fails, the
	// recording is sent as it was saved.
	Level func(ctx context.Context, sound []byte, longest float64) ([]byte, error)
	// Moves reads the stick figure drawn from a reference, and nothing else.
	Moves func(ctx context.Context, userID, id string, max int64) ([]byte, string, error)
	// Reference cuts a short, silent piece out of that figure. Optional: without
	// it a clip follows words.
	Reference func(ctx context.Context, video []byte, start, seconds float64) ([]byte, error)
	// shared is the look and light every shot of this video carries.
	shared string
	// light is the one light source every shot of this video is lit by.
	light string
	// onScreen is what a clip the person checked shows, or "".
	onScreen string
	// filmedBy is who holds the phone in a checked clip of the person, or "".
	filmedBy string
	// language is what the words are said in, as picked for the video, or "".
	language string
	// way ends each shot of a checked clip: how the person talks, or how the
	// place is filmed.
	way string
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
	b.shared, b.light = sharedLook(req), lightFor(req)
	b.onScreen, b.filmedBy, b.language, b.way = req.OnScreen, req.FilmedBy, req.Language, wayOf(req)
	switch req.Engine {
	case EngineKling4:
		return b.buildKling4(ctx, job, req)
	case EngineSeedance, EngineSeedance2, EngineSeedance2Fast, EngineSeedance2Mini, EngineHappyWan:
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
		return b.castShot(ctx, s.Prompt, s.Seconds, cap-personTagCost, "") + " " + PersonTag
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
		person := map[string]any{
			"name":               PersonElement,
			"description":        "the person on camera and the place, the same in every shot",
			"element_input_urls": []string{refs.Sheet.Portrait, refs.Sheet.Scene},
		}
		if voice := b.personVoice(ctx, job, req); voice != "" {
			person["element_input_audio_urls"] = []string{voice}
		}
		input["kling_elements"] = []map[string]any{person}
	}
	if opens {
		// With a picture the clip follows its shape, so no aspect ratio is sent.
		input["image_urls"] = []string{refs.FirstFrame}
	} else {
		input["aspect_ratio"] = ratioOf(req)
	}
	return transform.Prepared{Model: Model, Input: input}, nil
}

// The model takes a recording of the person of 5 to 30 seconds.
const (
	MinVoiceSampleSeconds = 5
	MaxVoiceSampleSeconds = 30
)

// personVoice hosts the picked person's recording for a clip they speak in,
// or returns "" when there is none, the clip is silent, or the recording is
// not one the model takes. A clip is never held up for its voice: without it
// the model picks a voice of its own.
func (b Builder) personVoice(ctx context.Context, job jobs.Job, req Request) string {
	return b.voiceSample(ctx, job, req, MinVoiceSampleSeconds, MaxVoiceSampleSeconds)
}

// voiceSample is personVoice for a model that takes a recording of shortest
// to longest seconds. A longer recording is cut: dropping it would let a
// stranger speak for the person.
func (b Builder) voiceSample(ctx context.Context, job jobs.Job, req Request, shortest, longest float64) string {
	if req.VoiceMediaID == "" || !req.Sound {
		return ""
	}
	data, mime, err := b.Pictures.Load(ctx, job.UserID, req.VoiceMediaID, kie.MaxInputBytes)
	if err != nil {
		slog.Warn("person's voice could not be read, the model picks a voice", "job_id", job.ID, "error", err)
		return ""
	}
	seconds, ok := mediatime.Seconds(data, mime)
	tooLong := seconds > longest
	if !ok || seconds < shortest || longest == 0 || (tooLong && b.Level == nil) {
		slog.Warn("person's voice is not a length the model takes, the model picks a voice", "job_id", job.ID, "seconds", seconds, "read", ok, "shortest", shortest, "longest", longest)
		return ""
	}
	if b.Level != nil {
		keep := 0.0
		if tooLong {
			keep = longest - voiceCutMargin
		}
		if leveled, err := b.Level(ctx, data, keep); err != nil && tooLong {
			slog.Warn("person's voice could not be cut to a length the model takes, the model picks a voice", "job_id", job.ID, "error", err)
			return ""
		} else if err != nil {
			slog.Warn("person's voice could not be leveled, it is sent as saved", "job_id", job.ID, "error", err)
		} else {
			data, mime = leveled, leveledVoiceMime
		}
	}
	if !voiceTaken(mime) {
		slog.Warn("person's voice is not a kind the model takes, the model picks a voice", "job_id", job.ID, "mime", mime)
		return ""
	}
	url, err := b.Uploader.Upload(ctx, req.VoiceMediaID+soundExtension(mime), mime, data)
	if err != nil {
		slog.Warn("person's voice could not be hosted, the model picks a voice", "job_id", job.ID, "error", err)
		return ""
	}
	return url
}

// voiceCutMargin keeps a cut recording under the limit, since an encoded file
// runs a little longer than the sound in it.
const voiceCutMargin = 0.5

// leveledVoiceMime is what a leveled voice sample is.
const leveledVoiceMime = "audio/wav"

// voiceTaken says whether a model takes a recording of this kind. Anything
// else, such as a phone's M4A, makes it refuse the whole clip.
func voiceTaken(mime string) bool {
	ext := soundExtension(mime)
	return ext == ".wav" || (ext == ".mp3" && strings.HasPrefix(strings.ToLower(mime), "audio/mpeg"))
}

func soundExtension(mime string) string {
	base, _, _ := strings.Cut(mime, ";")
	switch strings.ToLower(strings.TrimSpace(base)) {
	case "audio/wav", "audio/x-wav":
		return ".wav"
	case "audio/mp4", "audio/aac":
		return ".m4a"
	case "audio/ogg":
		return ".ogg"
	}
	return ".mp3"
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
	if req.OnScreen != "" {
		url, err := b.picture(ctx, job.UserID, checkedPicture(req))
		if err != nil {
			return References{}, err
		}
		return References{FirstFrame: url}, nil
	}
	if req.PersonMediaID != "" {
		refs, kept, err := b.picked(ctx, job, req)
		if err != nil || kept {
			return refs, err
		}
	}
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

// picked finds what keeps a picked person in every shot: their own photo and
// a scene drawn from it, with the product or place this part shows. It
// reports false when no scene is made, and the clip then opens on its picture
// as it did before.
func (b Builder) picked(ctx context.Context, job jobs.Job, req Request) (References, bool, error) {
	hero, ok := b.Hero.(PersonHero)
	if !ok {
		return References{}, false, nil
	}
	photo, err := b.picture(ctx, job.UserID, req.PersonMediaID)
	if err != nil {
		return References{}, false, err
	}
	pick := PersonPick{Photo: photo, Setting: settingOf(req)}
	if req.ImageMediaID != "" && req.ImageMediaID != req.PersonMediaID {
		if pick.With, err = b.picture(ctx, job.UserID, req.ImageMediaID); err != nil {
			return References{}, false, err
		}
	}
	sum := sha256.Sum256([]byte(req.PersonMediaID + "\x00" + req.ImageMediaID + "\x00" + pick.Setting))
	pick.Key = hex.EncodeToString(sum[:])
	sheet, err := hero.PersonSheet(ctx, job.UserID, pick, ratioOf(req))
	if errors.Is(err, ErrHeroDrawing) {
		return References{}, false, transform.ErrNotReady
	}
	if err != nil {
		slog.Warn("picked person's scene failed, opening the clip on the picture", "job_id", job.ID, "error", err)
		return References{}, false, nil
	}
	if sheet.Scene == "" || sheet.Portrait == "" {
		return References{}, false, nil
	}
	return References{Sheet: sheet}, true, nil
}

// settingOf is where a clip is set: the video's look, or else what its first
// shot shows.
func settingOf(req Request) string {
	if req.Look != "" {
		return req.Look
	}
	scene := SceneText(req.Scenes[0].Prompt)
	if scene == "" {
		scene = req.Scenes[0].Prompt
	}
	return clipRunes(scene, maxStillPrompt)
}

// PersonPhoto is the picked person's own photo, where a finished clip can be
// compared with it, or "" when the clip has no picked person.
func (b Builder) PersonPhoto(ctx context.Context, job jobs.Job) string {
	req, err := ParseArgs(job.Input)
	if err != nil || !req.ShowsPerson() {
		return ""
	}
	url, err := b.uploadPicture(ctx, job.UserID, req.PersonMediaID)
	if err != nil {
		return ""
	}
	return url
}
