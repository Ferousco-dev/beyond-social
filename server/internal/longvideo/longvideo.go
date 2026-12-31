// Package longvideo makes a long video on the server, part by part, so the
// person can close the page: it starts up to three parts at once, records
// their voices, lip-syncs the parts said to the camera, copies each finished
// clip into the person's files, quietly remakes a part that fails, and emails
// the person when the whole video is ready.
package longvideo

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/funds"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
)

// State is where the whole video is.
type State string

const (
	StateRunning   State = "running"
	StatePaused    State = "paused"
	StateCompleted State = "completed"
	StateFailed    State = "failed"
)

// PartState is where one part is.
type PartState string

const (
	PartPending   PartState = "pending"
	PartRunning   PartState = "running"
	PartCompleted PartState = "completed"
	PartFailed    PartState = "failed"
)

const (
	// MaxParts matches the editor's limit on one long video.
	MaxParts = 24
	// MaxSeconds is the longest finished video, three minutes.
	MaxSeconds = 180
	// MaxInFlight is how many parts are made at once, the server's limit per person.
	MaxInFlight = 3
	// MaxAttempts is how many times a part is made before the video gives up on it.
	MaxAttempts = 3
	// Lease holds a claimed video while one step runs: longer than StepTimeout, so no second worker takes it mid-step.
	Lease = 6 * time.Minute
	// StepTimeout bounds one step; copying a clip in can take a while.
	StepTimeout = 5 * time.Minute
	// Every is how often a running video is looked at again.
	Every = 10 * time.Second
	// PausedEvery is how often a video waiting on credits tries again.
	PausedEvery = time.Minute
	// PausedGiveUpAfter stops a video still waiting on credits or a limit this
	// long after it was made, so a top-up days later is not spent on a video the
	// person has moved on from. What was made stays on the timeline.
	PausedGiveUpAfter = 3 * 24 * time.Hour
)

var (
	ErrNotFound = errors.New("long video not found")
	ErrInvalid  = errors.New("invalid long video")
)

// Part is one clip of the video. A part of the person's own footage arrives
// already completed, with its media and where in that footage it starts.
type Part struct {
	Position int       `json:"position"`
	Key      string    `json:"key"`
	Prompt   string    `json:"prompt"`
	Seconds  int       `json:"seconds"`
	State    PartState `json:"state"`
	Says     string    `json:"says,omitempty"`
	Talk     bool      `json:"talk,omitempty"`
	// Spoken means the video model films the person saying Says and makes the
	// voice itself, in the same clip. No voice is recorded apart from it.
	Spoken       bool   `json:"spoken,omitempty"`
	Shots        []Shot `json:"shots,omitempty"`
	VoiceKey     string `json:"voice_key,omitempty"`
	ImageMediaID string `json:"image_media_id,omitempty"`
	// PersonMediaID is a photo of the person the user picked, kept in every shot of the part.
	PersonMediaID string `json:"person_media_id,omitempty"`
	// PersonVoiceMediaID is a recording of that person talking, so the words
	// the video model says in a spoken part are in their voice.
	PersonVoiceMediaID string `json:"person_voice_media_id,omitempty"`
	// PlaceMediaIDs are more of the person's own photos of the place this part
	// shows, such as other sides of the same room.
	PlaceMediaIDs []string `json:"place_media_ids,omitempty"`
	// OnScreen is what a part the person checked shows: the person or a place.
	OnScreen string `json:"on_screen,omitempty"`
	// FilmedBy is who holds the phone where the person is seen: generate.FilmedBySelf,
	// generate.FilmedByOther, or empty to leave it to the shot.
	FilmedBy string `json:"filmed_by,omitempty"`
	// Language is what the words are said in, or empty to read it from them.
	Language string `json:"language,omitempty"`
	// Camera and Manner are the person's own words for how this part is filmed
	// and how they talk in it, or empty for ours.
	Camera string `json:"camera,omitempty"`
	Manner string `json:"manner,omitempty"`
	// ReferenceMediaID is the video whose movement this part follows, and
	// ReferenceStart is where in it the part's short piece begins.
	ReferenceMediaID string  `json:"reference_media_id,omitempty"`
	ReferenceStart   float64 `json:"reference_start,omitempty"`

	JobID        string `json:"job_id,omitempty"`
	VoiceJobID   string `json:"voice_job_id,omitempty"`
	MediaID      string `json:"media_id,omitempty"`
	VoiceMediaID string `json:"voice_media_id,omitempty"`
	// InTake marks a part whose words are in the voice take of an earlier
	// part, so one take runs across the cuts and it records none of its own.
	InTake        bool    `json:"in_take,omitempty"`
	SourceSeconds float64 `json:"source_seconds,omitempty"`
	TrimIn        float64 `json:"trim_in,omitempty"`
	Attempts      int     `json:"attempts"`
	// CopyTries counts how often a finished clip or voice could not be saved.
	CopyTries int    `json:"copy_tries,omitempty"`
	Message   string `json:"message,omitempty"`
	// Unsaved marks a part whose finished, paid clip or voice could not be saved.
	Unsaved bool `json:"unsaved,omitempty"`
	// Why is the last reason this part's job gave for failing, in our own
	// plain words, kept across tries so a part that gives up can say it.
	Why string `json:"why,omitempty"`
}

// Shot is one short cut inside a part. A part with shots is filmed as those
// cuts in one clip; a part without is one take.
type Shot struct {
	Prompt  string `json:"prompt"`
	Seconds int    `json:"seconds"`
}

// Video is one long video and its parts, in order.
type Video struct {
	ID           string    `json:"id"`
	UserID       string    `json:"-"`
	ProjectID    string    `json:"project_id"`
	State        State     `json:"state"`
	AspectRatio  string    `json:"aspect_ratio"`
	Sound        bool      `json:"sound"`
	Look         string    `json:"look,omitempty"`
	Voice        string    `json:"voice,omitempty"`
	ImageMediaID string    `json:"image_media_id,omitempty"`
	NotifyEmail  bool      `json:"notify_email"`
	Message      string    `json:"message,omitempty"`
	Parts        []Part    `json:"parts"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
	CompletedAt  time.Time `json:"completed_at,omitzero"`
}

// Store keeps long videos. Claim leases due videos to one runner at a time.
type Store interface {
	Create(ctx context.Context, v Video, key string) (Video, bool, error)
	Get(ctx context.Context, userID, id string) (Video, error)
	Claim(ctx context.Context, n int, lease time.Duration) ([]Video, error)
	Save(ctx context.Context, v Video, next time.Duration) error
	Delete(ctx context.Context, userID, id string) error
	// Recent lists the person's videos still being made or finished since a moment, newest first.
	Recent(ctx context.Context, userID string, since time.Time, limit int) ([]Video, error)
}

// RecentWindow is how long a finished video keeps its tick in the person's list.
const RecentWindow = 24 * time.Hour

// Funds says whether the provider account can pay for all of a video.
type Funds interface {
	Check(ctx context.Context, r funds.Request) error
}

// Scenes starts an AI clip.
type Scenes interface {
	Submit(ctx context.Context, userID string, r generate.Request, key string) (jobs.Job, bool, error)
}

// Voices records spoken words.
type Voices interface {
	Submit(ctx context.Context, userID, jobType string, args map[string]any, key string) (jobs.Job, bool, error)
}

// Talking lip-syncs a finished voice to a face.
type Talking interface {
	Submit(ctx context.Context, userID string, in kietools.TalkingScene, key string) (jobs.Job, bool, error)
}

// Jobs reads one of the person's own jobs.
type Jobs interface {
	Get(ctx context.Context, userID, id string) (jobs.Job, error)
}

// Media copies a finished file into the person's own storage.
type Media interface {
	AdoptVideo(ctx context.Context, userID, jobID, sourceURL, name string) (media.Descriptor, error)
	AdoptAudio(ctx context.Context, userID, jobID, sourceURL, name string) (media.Descriptor, error)
}

// Notifier emails the person about the finished video, with a link to its project.
type Notifier interface {
	ProjectReady(userID, projectID string)
	ProjectFailed(userID, projectID string)
}

// Done reports whether every part is in: its clip, and its voice when that is laid under it.
func (p Part) Done() bool {
	return p.MediaID != "" && (!p.voicedOver() || p.InTake || p.VoiceMediaID != "")
}

// KeptCharge reports whether something made for a failed part was paid for:
// a clip or a voice that finished before the other half gave up.
func (p Part) KeptCharge() bool {
	return p.State == PartFailed && (p.MediaID != "" || p.VoiceMediaID != "" || p.Unsaved || (p.Talk && p.JobID != ""))
}

// voicedOver is a part whose words are heard over the pictures, not said to the camera.
func (p Part) voicedOver() bool {
	return p.Says != "" && !p.Talk && !p.Spoken
}

// SpokenPrompt is what a spoken part is filmed from: what it shows, then the
// words word for word, which the shot writer keeps as they are.
func SpokenPrompt(p Part) string {
	return strings.TrimSpace(p.Prompt) + "\nSays: " + strings.Join(strings.Fields(p.Says), " ")
}

// Progress is the share of parts that are in, from 0 to 100.
func (v Video) Progress() int {
	if len(v.Parts) == 0 {
		return 0
	}
	done := 0
	for _, p := range v.Parts {
		if p.Done() {
			done++
		}
	}
	return done * 100 / len(v.Parts)
}
