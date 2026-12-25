package generate

import (
	"context"
	"fmt"
	"log/slog"
	"slices"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/mediatime"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// The Seedance family and HappyWan on KIE share one shape: a first frame or
// reference pictures, never both, a prompt that holds every planned cut, and
// sound that can be switched off. Fields, limits and prices from docs.kie.ai,
// read 16 and 24 Dec 2026.
const (
	ModelSeedance      = "bytedance/seedance-2-5"
	ModelSeedance2     = "bytedance/seedance-2"
	ModelSeedance2Fast = "bytedance/seedance-2-fast"
	ModelSeedance2Mini = "bytedance/seedance-2-mini"
	ModelHappyWan      = "happywan/video"

	seedanceMinSeconds = 4
	// seedanceResolution keeps every Seedance clip at 720p: 1080p costs about
	// two and a half times as much a second, and Fast and Mini stop at 720p.
	seedanceResolution = "720p"
	// A voice recording Seedance follows runs 2 seconds to this many.
	seedanceMinVoice  = 2
	seedance2MaxVoice = 15
	seedance5MaxVoice = 30
	// A reference video Seedance copies the moves of runs 2 seconds to this many.
	seedanceMinReference  = 2
	seedance2MaxReference = 15
	seedance5MaxReference = 30
	// maxReferenceBytes is the largest reference video read from storage, the
	// same as the largest one Gemini watches.
	maxReferenceBytes = 50 << 20
)

// referenceMoves tells the model what the reference video is for: the way the
// camera and the presenter move, and nothing it shows or says.
const referenceMoves = "The video clip is a reference for movement only. Copy its camera moves, framing changes, pace and how the presenter walks, turns, looks and points. Never copy anything it shows or says: not the person, their face, hair, clothes or voice, not the words, not any text, not the rooms."

// referenceFraming replaces the fixed distance when a reference sets the moves.
const referenceFraming = "Framing and camera: follow the reference clip's moves for this shot."

type omniModel struct {
	model      string
	resolution string
	soundField string
	// taskField names how references are used; "" for a model with no such field.
	taskField string
	// maxVoice is the longest voice recording the model takes, 0 for none.
	maxVoice float64
	// maxReference is the longest reference video the model takes, 0 for none.
	maxReference float64
}

var omniModels = map[string]omniModel{
	EngineSeedance:      {model: ModelSeedance, resolution: seedanceResolution, soundField: "generate_audio", taskField: "omni_reference_task_type", maxVoice: seedance5MaxVoice, maxReference: seedance5MaxReference},
	EngineSeedance2:     {model: ModelSeedance2, resolution: seedanceResolution, soundField: "generate_audio", maxVoice: seedance2MaxVoice, maxReference: seedance2MaxReference},
	EngineSeedance2Fast: {model: ModelSeedance2Fast, resolution: seedanceResolution, soundField: "generate_audio", maxVoice: seedance2MaxVoice, maxReference: seedance2MaxReference},
	EngineSeedance2Mini: {model: ModelSeedance2Mini, resolution: seedanceResolution, soundField: "generate_audio", maxVoice: seedance2MaxVoice, maxReference: seedance2MaxReference},
	EngineHappyWan:      {model: ModelHappyWan, resolution: "1080P", soundField: "audio", taskField: "reference_task_type"},
}

// fits says whether the model can make a clip this long.
func fits(engine string, req Request) bool {
	return !IsSeedance(engine) || req.TotalSeconds() >= seedanceMinSeconds
}

// sameFraming holds the camera at one distance in every part of a video.
// Parts are made apart, and without it one comes back as a close selfie and
// the next from across the room, which jumps at the join.
const sameFraming = "Framing: the person is seen from the waist up, at eye level, from about two metres away. Hold this same distance for the whole clip."

// buildReal makes a Seedance clip from the real things a person saved: their
// own photo, their photos of the place, and a recording of their voice. No
// picture is drawn first, so the home in the clip is the home in the photos.
func (b Builder) buildReal(ctx context.Context, job jobs.Job, req Request, m omniModel) (transform.Prepared, error) {
	person, err := b.picture(ctx, job.UserID, req.PersonMediaID)
	if err != nil {
		return transform.Prepared{}, err
	}
	pictures := []string{person}
	shown := req.PlaceMediaIDs
	if req.ImageMediaID != "" && req.ImageMediaID != req.PersonMediaID && !slices.Contains(shown, req.ImageMediaID) && len(shown) < MaxPlacePhotos {
		// The product or place this part shows is followed as it is too.
		shown = append([]string{req.ImageMediaID}, shown...)
	}
	for _, id := range shown {
		place, err := b.picture(ctx, job.UserID, id)
		if err != nil {
			return transform.Prepared{}, err
		}
		pictures = append(pictures, place)
	}
	input := map[string]any{
		"duration":             req.TotalSeconds(),
		"resolution":           m.resolution,
		m.soundField:           req.Sound,
		"aspect_ratio":         ratioOf(req),
		"reference_image_urls": pictures,
	}
	if m.taskField != "" {
		input[m.taskField] = "reference"
	}
	var prompt strings.Builder
	prompt.WriteString("Picture 1 is the person on camera. Keep their face, hair and build exactly as in that picture in every shot.\n")
	if places := len(pictures) - 1; places == 1 {
		prompt.WriteString("Picture 2 is real and is what the clip shows. Keep it exactly as it is: the walls, floor, windows, furniture, objects and light, with nothing added or removed.\n")
	} else if places > 1 {
		fmt.Fprintf(&prompt, "Pictures 2 to %d are real and are what the clip shows. Keep them exactly as they are: the walls, floor, windows, furniture, objects and light, with nothing added or removed.\n", len(pictures))
	}
	framing := sameFraming
	if req.UsesReference() {
		clip, err := b.referenceClip(ctx, job, req, m)
		if err != nil {
			return transform.Prepared{}, err
		}
		input["reference_video_urls"] = []string{clip}
		framing = referenceFraming
		prompt.WriteString(referenceMoves + "\n")
	}
	prompt.WriteString(framing + "\n")
	if voice := b.voiceSample(ctx, job, req, seedanceMinVoice, m.maxVoice); voice != "" {
		input["reference_audio_urls"] = []string{voice}
		prompt.WriteString("The audio clip is this person's own voice. Every word they say is in that voice.\n")
	}
	if len(req.Scenes) == 1 {
		prompt.WriteString(b.castShot(ctx, req.Scenes[0].Prompt, req.Scenes[0].Seconds, MaxSingleRunes, framing))
	} else {
		for i, s := range req.Scenes {
			fmt.Fprintf(&prompt, "Shot %d, %d seconds: %s\n", i+1, s.Seconds, b.castShot(ctx, s.Prompt, s.Seconds, MaxShotRunes, framing))
		}
	}
	input["prompt"] = strings.TrimSpace(prompt.String())
	return transform.Prepared{Model: m.model, Input: input}, nil
}

// referenceClip cuts this clip's stretch of the reference video, as long as
// the clip and no longer than the model takes, and hosts it for the model. The
// clip is charged double for it, so one that cannot be made fails the clip,
// which refunds it, instead of quietly making it without.
func (b Builder) referenceClip(ctx context.Context, job jobs.Job, req Request, m omniModel) (string, error) {
	unusable := &transform.UserError{Message: "The reference video could not be used. Try another link."}
	if b.Reference == nil || m.maxReference == 0 {
		return "", unusable
	}
	data, mime, err := b.Pictures.Load(ctx, job.UserID, req.ReferenceMediaID, maxReferenceBytes)
	if err != nil {
		slog.Warn("reference video could not be read", "job_id", job.ID, "error", err)
		return "", unusable
	}
	start, seconds, ok := referenceWindow(req.ReferenceStart, float64(req.TotalSeconds()), m.maxReference, data, mime)
	if !ok {
		slog.Warn("reference video is too short to copy", "job_id", job.ID)
		return "", unusable
	}
	clip, err := b.Reference(ctx, data, start, seconds)
	if err != nil {
		slog.Warn("reference video could not be cut", "job_id", job.ID, "error", err)
		return "", unusable
	}
	url, err := b.Uploader.Upload(ctx, req.ReferenceMediaID+"-"+job.ID+".mp4", "video/mp4", clip)
	if err != nil {
		return "", err
	}
	return url, nil
}

// referenceWindow is the stretch of the reference a clip copies: from start,
// as long as the clip and the model allow, moved back when it would run past
// the end. A reference under the model's shortest is refused.
func referenceWindow(start, clipSeconds, longest float64, data []byte, mime string) (float64, float64, bool) {
	seconds := min(clipSeconds, longest)
	if total, known := mediatime.Seconds(data, mime); known {
		if total < seedanceMinReference {
			return 0, 0, false
		}
		seconds = min(seconds, total)
		start = min(start, total-seconds)
	}
	if seconds < seedanceMinReference {
		return 0, 0, false
	}
	return max(start, 0), seconds, true
}

// buildOmni makes the task for a Seedance or HappyWan clip. A picture the
// person attached, or a still drawn for a clip on its own, opens the clip; a
// long video's sheet goes in as reference pictures so every part keeps the
// same person and place.
func (b Builder) buildOmni(ctx context.Context, job jobs.Job, req Request) (transform.Prepared, error) {
	m := omniModels[req.Engine]
	if IsSeedance(req.Engine) && req.PersonMediaID != "" {
		return b.buildReal(ctx, job, req, m)
	}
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
		setTask(input, m)
		lead = "The first picture shows who is on camera and where, and the second is a close-up of that person. Keep that person, their clothes and the place exactly the same in every shot."
	case refs.Sheet.Scene != "":
		input["reference_image_urls"] = []string{refs.Sheet.Scene}
		setTask(input, m)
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

// setTask says the pictures are references, for a model that has a field for it.
func setTask(input map[string]any, m omniModel) {
	if m.taskField != "" {
		input[m.taskField] = "reference"
	}
}
