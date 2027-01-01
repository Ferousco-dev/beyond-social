// Package generate makes a new video from a prompt or a script with Kling 3.0
// on KIE, optionally starting from a picture the user attached. One request is
// one clip of at most 15 seconds; a longer script is several requests.
package generate

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/google/uuid"
)

// JobType is the type under which clips are stored and claimed.
const JobType = "video_generate"

// Model is the KIE model every clip uses. Kling is the product's model.
const Model = "kling-3.0/video"

// Limits from the model's documentation.
const (
	MinClipSeconds   = 3
	MaxClipSeconds   = 15
	MaxShotSeconds   = 12
	MaxScenes        = 5
	MaxShotRunes     = 500
	MaxSingleRunes   = 2500
	maxActivePerUser = 3
)

var (
	ErrInvalid     = errors.New("invalid video request")
	ErrTooManyBusy = errors.New("too many videos in progress")
)

var aspectRatios = map[string]bool{"16:9": true, "9:16": true, "1:1": true}

// Scene is one shot: what to show and how long.
type Scene struct {
	Prompt  string
	Seconds int
}

// Request is one clip.
type Request struct {
	Scenes []Scene
	// ImageMediaID is a picture the user attached, used as the first frame.
	ImageMediaID string
	// PersonMediaID is a photo of the person the user picked. They are kept
	// in every shot, not only where the clip opens.
	PersonMediaID string
	// VoiceMediaID is a recording of the picked person talking. It goes with
	// their photo so the words the model says are in their voice.
	VoiceMediaID string
	// AspectRatio is ignored when there is a picture: the clip follows it.
	AspectRatio string
	// Sound asks the model for speech, effects and ambience, which costs more.
	Sound bool
	// NotifyEmail sends the owner an email when the clip finishes.
	NotifyEmail bool
	// Engine is the video model, set by the server when the clip is queued so
	// the price and the model always agree. Empty is Kling 3.0.
	Engine string
	// Look says who is on camera and where, the same for every part of a long
	// video. With a hero photo on, it is drawn once and every part follows it.
	Look string
	// PlaceMediaIDs are the person's own photos of the real place this clip is
	// set in, such as the rooms of a home. Seedance follows them as they are.
	PlaceMediaIDs []string
	// OnScreen says what the clip shows when the person checked it line by
	// line: OnScreenPerson or OnScreenPlace. The clip is then made from their
	// saved pictures and the words they read, with nothing drawn or rewritten.
	// Empty leaves both to the server.
	OnScreen string
	// ReferenceMediaID is the stick figure whose movement a checked clip follows, and
	// ReferenceStart is where in it, in seconds, this clip's short piece begins.
	ReferenceMediaID string
	ReferenceStart   float64
	// FilmedBy is who holds the phone in a checked clip of the person, from the
	// first frame to the last. Empty leaves it to the shot.
	FilmedBy string
	// Language is what the words are said in, as an English name such as
	// "Spanish", or empty to read it from the words.
	Language string
	// Camera is how the person asked for a checked clip to be filmed, and Manner
	// how they asked to talk in it, in their own words. Empty keeps ours.
	Camera string
	Manner string
}

const (
	// FilmedBySelf is a selfie: the phone is in the person's own hand throughout.
	FilmedBySelf = "self"
	// FilmedByOther is a clip filmed by someone else: the person is seen whole,
	// from a few steps away, for the whole clip.
	FilmedByOther = "other"
	// FilmedByReference is a clip filmed by someone else the way the reference
	// video is: the shot says how close the camera is, and it is never a selfie.
	FilmedByReference = "reference"
)

// KnownFilmedBy says whether this is a way of filming a clip can ask for.
func KnownFilmedBy(by string) bool {
	return by == "" || by == FilmedBySelf || by == FilmedByOther || by == FilmedByReference
}

const (
	// OnScreenPerson is the person talking to the camera in their own photo.
	OnScreenPerson = "person"
	// OnScreenPlace is a saved picture on its own. The person is heard over
	// it and never seen.
	OnScreenPlace = "place"
)

// checkOnScreen holds a checked clip to the pictures it needs.
func (r Request) checkOnScreen() error {
	switch r.OnScreen {
	case "":
		return nil
	case OnScreenPerson:
		if r.PersonMediaID != "" {
			return nil
		}
	case OnScreenPlace:
		if r.PersonMediaID != "" && r.ImageMediaID != "" && r.ImageMediaID != r.PersonMediaID {
			return nil
		}
	}
	return fmt.Errorf("%w: what is on screen does not match the pictures", ErrInvalid)
}

// ShowsPerson says whether the picked person is seen in the clip.
func (r Request) ShowsPerson() bool {
	return r.PersonMediaID != "" && r.OnScreen != OnScreenPlace
}

// Engines.
const (
	EngineKling3   = ""
	EngineKling4   = "kling-4.0"
	EngineSeedance = "seedance-2.5"
	// The Seedance 2.0 family: the same request as 2.5 at a lower price, in
	// clips of up to 15 seconds.
	EngineSeedance2     = "seedance-2.0"
	EngineSeedance2Fast = "seedance-2.0-fast"
	EngineSeedance2Mini = "seedance-2.0-mini"
	EngineHappyWan      = "happywan"
	// EngineAuto is an admin setting, never a clip's engine: Gemini picks one
	// of the models switched on for automatic choice, per clip.
	EngineAuto = "auto"
	// DefaultEngine makes every clip until an admin picks another model: it
	// takes the person's real photo, their real rooms and their own voice.
	DefaultEngine = EngineSeedance2
)

// Engines lists every model a clip can be made with, Kling 3.0 first.
var Engines = []string{EngineKling3, EngineKling4, EngineSeedance, EngineSeedance2, EngineSeedance2Fast, EngineSeedance2Mini, EngineHappyWan}

// IsSeedance says whether the model is one of the Seedance family, which take
// a person's real photo, real photos of the place and a voice recording.
func IsSeedance(engine string) bool {
	switch engine {
	case EngineSeedance, EngineSeedance2, EngineSeedance2Fast, EngineSeedance2Mini:
		return true
	}
	return false
}

// MaxPlacePhotos is how many photos of the real place one clip can follow.
// Seedance 2.0 takes nine pictures in all; one is kept for the person.
const MaxPlacePhotos = 8

// KnownEngine says whether a clip can be made with this model.
func KnownEngine(engine string) bool {
	for _, known := range Engines {
		if engine == known {
			return true
		}
	}
	return false
}

// MaxLookRunes bounds the look line, as the form's continuity field does.
const MaxLookRunes = 300

// TotalSeconds is the length of the clip.
func (r Request) TotalSeconds() int {
	total := 0
	for _, s := range r.Scenes {
		total += s.Seconds
	}
	return total
}

// Validate checks a request against the model's limits.
func (r Request) Validate() error {
	if len(r.Scenes) == 0 || len(r.Scenes) > MaxScenes {
		return fmt.Errorf("%w: a clip has 1 to %d scenes", ErrInvalid, MaxScenes)
	}
	total := r.TotalSeconds()
	if total < MinClipSeconds || total > MaxClipSeconds {
		return fmt.Errorf("%w: a clip runs %d to %d seconds, not %d", ErrInvalid, MinClipSeconds, MaxClipSeconds, total)
	}
	for i, s := range r.Scenes {
		runes := utf8.RuneCountInString(strings.TrimSpace(s.Prompt))
		limit := MaxShotRunes
		if len(r.Scenes) == 1 {
			limit = MaxSingleRunes
		}
		if runes == 0 || runes > limit {
			return fmt.Errorf("%w: scene %d needs a description of up to %d characters", ErrInvalid, i+1, limit)
		}
		if len(r.Scenes) > 1 && (s.Seconds < 1 || s.Seconds > MaxShotSeconds) {
			return fmt.Errorf("%w: scene %d must run 1 to %d seconds", ErrInvalid, i+1, MaxShotSeconds)
		}
	}
	if !KnownEngine(r.Engine) {
		return fmt.Errorf("%w: unknown video model", ErrInvalid)
	}
	if utf8.RuneCountInString(r.Look) > MaxLookRunes {
		return fmt.Errorf("%w: the look runs up to %d characters", ErrInvalid, MaxLookRunes)
	}
	if r.AspectRatio != "" && !aspectRatios[r.AspectRatio] {
		return fmt.Errorf("%w: unsupported aspect ratio", ErrInvalid)
	}
	if len(r.PlaceMediaIDs) > MaxPlacePhotos {
		return fmt.Errorf("%w: a clip follows up to %d photos of the place", ErrInvalid, MaxPlacePhotos)
	}
	for _, id := range r.PlaceMediaIDs {
		if _, err := uuid.Parse(id); err != nil {
			return fmt.Errorf("%w: unknown picture", ErrInvalid)
		}
	}
	for _, id := range []string{r.ImageMediaID, r.PersonMediaID, r.VoiceMediaID} {
		if id == "" {
			continue
		}
		if _, err := uuid.Parse(id); err != nil {
			return fmt.Errorf("%w: unknown picture", ErrInvalid)
		}
	}
	if err := r.checkReference(); err != nil {
		return err
	}
	if r.VoiceMediaID != "" && r.PersonMediaID == "" {
		return fmt.Errorf("%w: a voice goes with a picked person", ErrInvalid)
	}
	if !KnownFilmedBy(r.FilmedBy) || (r.FilmedBy != "" && r.OnScreen != OnScreenPerson) {
		return fmt.Errorf("%w: who films does not match what is on screen", ErrInvalid)
	}
	if !KnownLanguage(r.Language) {
		return fmt.Errorf("%w: a language is a short name", ErrInvalid)
	}
	if utf8.RuneCountInString(r.Camera) > MaxWayRunes || utf8.RuneCountInString(r.Manner) > MaxWayRunes {
		return fmt.Errorf("%w: the camera and the way they talk run up to %d characters each", ErrInvalid, MaxWayRunes)
	}
	if (r.Camera != "" && r.OnScreen == "") || (r.Manner != "" && r.OnScreen != OnScreenPerson) {
		return fmt.Errorf("%w: only a checked clip can be told how to film", ErrInvalid)
	}
	return r.checkOnScreen()
}

// ParseArgs reads a request from workflow step arguments, which arrive as
// decoded JSON. Unknown fields are refused so a plan cannot carry extras.
func ParseArgs(args map[string]any) (Request, error) {
	var r Request
	for name := range args {
		switch name {
		case "scenes", "image_media_id", "person_media_id", "voice_media_id", "aspect_ratio", "sound", "notify_email", "engine", "look", "place_media_ids", "reference_media_id", "reference_start", "on_screen", "filmed_by", "camera", "manner", "language":
		default:
			return Request{}, fmt.Errorf("%w: unknown argument %q", ErrInvalid, name)
		}
	}
	scenes, _ := args["scenes"].([]any)
	for _, raw := range scenes {
		m, ok := raw.(map[string]any)
		if !ok {
			return Request{}, fmt.Errorf("%w: a scene is malformed", ErrInvalid)
		}
		for name := range m {
			if name != "prompt" && name != "seconds" {
				return Request{}, fmt.Errorf("%w: unknown scene field %q", ErrInvalid, name)
			}
		}
		prompt, _ := m["prompt"].(string)
		seconds, ok := wholeSeconds(m["seconds"])
		if !ok {
			return Request{}, fmt.Errorf("%w: scene length must be whole seconds", ErrInvalid)
		}
		r.Scenes = append(r.Scenes, Scene{Prompt: strings.TrimSpace(prompt), Seconds: seconds})
	}
	r.ImageMediaID, _ = args["image_media_id"].(string)
	r.PersonMediaID, _ = args["person_media_id"].(string)
	r.VoiceMediaID, _ = args["voice_media_id"].(string)
	r.AspectRatio, _ = args["aspect_ratio"].(string)
	r.Sound, _ = args["sound"].(bool)
	r.NotifyEmail, _ = args["notify_email"].(bool)
	r.Engine, _ = args["engine"].(string)
	r.Look, _ = args["look"].(string)
	r.Look = strings.TrimSpace(r.Look)
	r.OnScreen, _ = args["on_screen"].(string)
	r.Language, _ = args["language"].(string)
	r.FilmedBy, _ = args["filmed_by"].(string)
	r.Camera, _ = args["camera"].(string)
	r.Manner, _ = args["manner"].(string)
	r.ReferenceMediaID, _ = args["reference_media_id"].(string)
	r.ReferenceStart, _ = args["reference_start"].(float64)
	if places, given := args["place_media_ids"]; given {
		list, ok := places.([]any)
		if !ok {
			return Request{}, fmt.Errorf("%w: the place photos are malformed", ErrInvalid)
		}
		for _, raw := range list {
			id, ok := raw.(string)
			if !ok {
				return Request{}, fmt.Errorf("%w: the place photos are malformed", ErrInvalid)
			}
			r.PlaceMediaIDs = append(r.PlaceMediaIDs, id)
		}
	}
	return r, r.Validate()
}

func wholeSeconds(v any) (int, bool) {
	switch n := v.(type) {
	case float64:
		if n == float64(int(n)) {
			return int(n), true
		}
	case int:
		return n, true
	}
	return 0, false
}

// Args is the reverse of ParseArgs: the arguments of a workflow step.
func (r Request) Args() map[string]any {
	scenes := make([]any, len(r.Scenes))
	for i, s := range r.Scenes {
		scenes[i] = map[string]any{"prompt": s.Prompt, "seconds": float64(s.Seconds)}
	}
	args := map[string]any{"scenes": scenes}
	if r.ImageMediaID != "" {
		args["image_media_id"] = r.ImageMediaID
	}
	if r.PersonMediaID != "" {
		args["person_media_id"] = r.PersonMediaID
	}
	if r.VoiceMediaID != "" {
		args["voice_media_id"] = r.VoiceMediaID
	}
	if r.AspectRatio != "" {
		args["aspect_ratio"] = r.AspectRatio
	}
	if r.Sound {
		args["sound"] = true
	}
	if r.NotifyEmail {
		args["notify_email"] = true
	}
	if r.Engine != EngineKling3 {
		args["engine"] = r.Engine
	}
	if r.Look != "" {
		args["look"] = r.Look
	}
	if len(r.PlaceMediaIDs) > 0 {
		places := make([]any, len(r.PlaceMediaIDs))
		for i, id := range r.PlaceMediaIDs {
			places[i] = id
		}
		args["place_media_ids"] = places
	}
	if r.OnScreen != "" {
		args["on_screen"] = r.OnScreen
	}
	if r.FilmedBy != "" {
		args["filmed_by"] = r.FilmedBy
	}
	if r.Language != "" {
		args["language"] = r.Language
	}
	if r.Camera != "" {
		args["camera"] = r.Camera
	}
	if r.Manner != "" {
		args["manner"] = r.Manner
	}
	if r.ReferenceMediaID != "" {
		args["reference_media_id"], args["reference_start"] = r.ReferenceMediaID, r.ReferenceStart
	}
	return args
}

// Jobs is the part of the job service generation uses.
type Jobs interface {
	Create(ctx context.Context, userID, jobType string, input map[string]any, idempotencyKey string) (jobs.Job, bool, error)
	CountActive(ctx context.Context, userID, jobType string) (int, error)
}

type Service struct {
	jobs    Jobs
	engine  func(context.Context) string
	allowed func(context.Context) []string
	picker  Picker
}

func NewService(j Jobs) *Service {
	return &Service{jobs: j, engine: func(context.Context) string { return DefaultEngine }}
}

// WithEngine reads the video model an admin chose for new clips.
func (s *Service) WithEngine(engine func(context.Context) string) *Service {
	s.engine = engine
	return s
}

// WithAutomatic reads the models Gemini may choose from when an admin set the
// engine to automatic, and the picker that chooses.
func (s *Service) WithAutomatic(allowed func(context.Context) []string, picker Picker) *Service {
	s.allowed, s.picker = allowed, picker
	return s
}

// Engine is the video model new clips are made with now: a model, or
// EngineAuto when Gemini chooses per clip.
func (s *Service) Engine(ctx context.Context) string {
	if engine := s.engine(ctx); engine == EngineAuto || KnownEngine(engine) {
		return engine
	}
	return DefaultEngine
}

// Candidates are the models a new clip may be made with: the admin's choice,
// or every model switched on for automatic choice. Never empty.
func (s *Service) Candidates(ctx context.Context) []string {
	engine := s.Engine(ctx)
	if engine != EngineAuto {
		return []string{engine}
	}
	var out []string
	if s.allowed != nil {
		for _, e := range s.allowed(ctx) {
			if KnownEngine(e) {
				out = append(out, e)
			}
		}
	}
	if len(out) == 0 {
		return []string{DefaultEngine}
	}
	return out
}

// Priced are the models a clip of this length may be charged for: the ones it
// may be made with, and Seedance when none of them is one, since a checked
// clip is made by Seedance whatever is switched on. A price shown from these
// is never lower than the price taken.
func (s *Service) Priced(ctx context.Context, seconds int) []string {
	out := s.Candidates(ctx)
	if seconds < seedanceMinSeconds || slices.ContainsFunc(out, IsSeedance) {
		return out
	}
	return append(slices.Clone(out), DefaultEngine)
}

// Submit queues one clip. Credits are held by the job service before anything
// runs, so a short balance fails here and nothing is queued.
func (s *Service) Submit(ctx context.Context, userID string, r Request, key string) (jobs.Job, bool, error) {
	if err := r.Validate(); err != nil {
		return jobs.Job{}, false, err
	}
	active, err := s.jobs.CountActive(ctx, userID, JobType)
	if err != nil {
		return jobs.Job{}, false, err
	}
	if active >= maxActivePerUser {
		return jobs.Job{}, false, ErrTooManyBusy
	}
	r.Engine = s.choose(ctx, r)
	slog.Info("clip queued", "model", engineName(r.Engine), "seconds", r.TotalSeconds(), "on_screen", r.OnScreen, "person", r.PersonMediaID != "", "place_photos", len(r.PlaceMediaIDs))
	return s.jobs.Create(ctx, userID, JobType, r.Args(), key)
}
