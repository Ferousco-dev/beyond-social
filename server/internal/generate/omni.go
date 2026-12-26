package generate

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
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
)

type omniModel struct {
	model      string
	resolution string
	soundField string
	// taskField names how references are used; "" for a model with no such field.
	taskField string
	// maxVoice is the longest voice recording the model takes, 0 for none.
	maxVoice float64
	// reference is whether a short piece of video can be followed for little more.
	reference bool
}

var omniModels = map[string]omniModel{
	EngineSeedance:      {model: ModelSeedance, resolution: seedanceResolution, soundField: "generate_audio", taskField: "omni_reference_task_type", maxVoice: seedance5MaxVoice},
	EngineSeedance2:     {model: ModelSeedance2, resolution: seedanceResolution, soundField: "generate_audio", maxVoice: seedance2MaxVoice, reference: true},
	EngineSeedance2Fast: {model: ModelSeedance2Fast, resolution: seedanceResolution, soundField: "generate_audio", maxVoice: seedance2MaxVoice, reference: true},
	EngineSeedance2Mini: {model: ModelSeedance2Mini, resolution: seedanceResolution, soundField: "generate_audio", maxVoice: seedance2MaxVoice, reference: true},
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

// voiceOfAudio asks for the sound of the person's voice and not the words they
// happened to say in the recording.
const voiceOfAudio = "Refer to the timbre in Audio 1 for the voice: the same person speaking, with the same pitch, accent, warmth and pace. Say only the words in this prompt, never the words heard in Audio 1, and keep the voice close and clear with no echo and no music."

// buildReal makes a Seedance clip from the real things a person saved: their
// own photo, their photos of the place, and a recording of their voice. No
// picture is drawn first, so the home in the clip is the home in the photos.
func (b Builder) buildReal(ctx context.Context, job jobs.Job, req Request, m omniModel) (transform.Prepared, error) {
	// The photos have their own light; naming another one asks for both.
	b.light = ""
	var pictures []string
	if req.ShowsPerson() {
		person, err := b.picture(ctx, job.UserID, req.PersonMediaID)
		if err != nil {
			return transform.Prepared{}, err
		}
		pictures = append(pictures, person)
	}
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
	first := 1
	if req.ShowsPerson() {
		first = 2
		prompt.WriteString("Image 1 is who the person on camera is. Keep their face, hair and build exactly as in that image in every shot.\n")
	}
	if last := len(pictures); last == first {
		fmt.Fprintf(&prompt, "Image %d is real and is what the clip shows. Keep it exactly as it is: the walls, floor, windows, furniture, objects and light, with nothing added or removed.\n", first)
	} else if last > first {
		fmt.Fprintf(&prompt, "Images %d to %d are real and are what the clip shows. Keep them exactly as they are: the walls, floor, windows, furniture, objects and light, with nothing added or removed.\n", first, last)
	}
	framing := sameFraming
	switch req.OnScreen {
	case OnScreenPerson:
		framing = checkedPersonFraming
		if len(pictures) == 1 {
			prompt.WriteString("They stay in the place and the light of that image.\n")
		} else {
			prompt.WriteString("The person is really there, filmed inside the place in Image 2: at their true size beside its furniture, feet on its floor, lit by its light. Only the person comes from Image 1, never its background.\n")
		}
	case OnScreenPlace:
		framing = ""
	}
	if framing != "" {
		prompt.WriteString(framing + "\n")
	}
	if voice := b.voiceSample(ctx, job, req, seedanceMinVoice, m.maxVoice); voice != "" {
		input["reference_audio_urls"] = []string{voice}
		prompt.WriteString(voiceOfAudio + "\n")
	}
	if piece := b.referencePiece(ctx, job, req); piece != "" {
		input["reference_video_urls"] = []string{piece}
		prompt.WriteString(referenceMoves + "\n")
	}
	if len(req.Scenes) == 1 {
		prompt.WriteString(b.castShot(ctx, req.Scenes[0].Prompt, req.Scenes[0].Seconds, MaxSingleRunes, framing))
	} else {
		for i, s := range req.Scenes {
			fmt.Fprintf(&prompt, "Shot %d, %d seconds: %s\n", i+1, s.Seconds, b.castShot(ctx, s.Prompt, s.Seconds, MaxShotRunes, framing))
		}
	}
	input["prompt"] = strings.TrimSpace(prompt.String()) + "\n" + realOnly
	return transform.Prepared{Model: m.model, Input: input}, nil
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
