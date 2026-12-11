package kietools

import (
	"context"
	"errors"
	"math"
	"strings"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
	"github.com/Ferousco-dev/beyond-social/server/internal/mediatime"
)

// TalkingScene is one part of a long video said to the camera: a finished
// voice recording lip-synced to a face, the picture attached or the face
// photo of the video's look.
type TalkingScene struct {
	VoiceJobID   string
	ImageMediaID string
	Look         string
	AspectRatio  string
	Prompt       string
}

// JobReader reads one of the person's own jobs.
type JobReader interface {
	Get(ctx context.Context, userID, id string) (jobs.Job, error)
}

// ErrVoiceNotReady means the voice job is not a finished recording of the person's.
var ErrVoiceNotReady = errors.New("the voice for this part is not ready")

// TalkingScenes queues talking parts. The voice is made first, as its own
// job, so the mouth follows a real recording; the part is charged for how
// long that recording plays.
type TalkingScenes struct {
	jobs  JobReader
	fetch Fetcher
	tools *Service
}

func NewTalkingScenes(j JobReader, f Fetcher, tools *Service) *TalkingScenes {
	return &TalkingScenes{jobs: j, fetch: f, tools: tools}
}

func (s *TalkingScenes) Submit(ctx context.Context, userID string, in TalkingScene, key string) (jobs.Job, bool, error) {
	in.Prompt, in.Look = strings.TrimSpace(in.Prompt), strings.TrimSpace(in.Look)
	if in.Prompt == "" || utf8.RuneCountInString(in.Prompt) > MaxPromptRunes {
		return jobs.Job{}, false, invalid("prompt must be text of up to %d characters", MaxPromptRunes)
	}
	voice, err := s.jobs.Get(ctx, userID, in.VoiceJobID)
	if errors.Is(err, jobs.ErrNotFound) {
		return jobs.Job{}, false, ErrVoiceNotReady
	}
	if err != nil {
		return jobs.Job{}, false, err
	}
	audioURL, _ := voice.Result[ResultKeys[JobSpeech]].(string)
	if voice.Type != JobSpeech || voice.Status != jobs.StatusCompleted || audioURL == "" {
		return jobs.Job{}, false, ErrVoiceNotReady
	}
	data, err := s.fetch.Fetch(ctx, audioURL, kie.MaxInputBytes)
	if err != nil {
		return jobs.Job{}, false, err
	}
	seconds := int(math.Ceil(recordingSeconds(data, "")))
	if seconds < MinTalkSeconds || seconds > MaxTalkSeconds {
		return jobs.Job{}, false, invalid("the voice runs %d seconds", seconds)
	}
	args := map[string]any{"audio_url": audioURL, "prompt": in.Prompt, "seconds": float64(seconds)}
	if in.ImageMediaID != "" {
		args["image_media_id"] = in.ImageMediaID
	} else {
		args["look"], args["aspect_ratio"] = in.Look, in.AspectRatio
	}
	if _, err := ParseTalk(args); err != nil {
		return jobs.Job{}, false, err
	}
	return s.tools.Submit(ctx, userID, JobTalk, args, key)
}

// recordingSeconds reads how long a recording plays. A fetched link carries
// no trusted type, so after the type given, each format the reader knows is
// tried, the strictest first; a file none of them reads is estimated long.
func recordingSeconds(data []byte, mimeType string) float64 {
	for _, candidate := range []string{mimeType, "audio/wav", "audio/mp4", "audio/ogg", "audio/mpeg"} {
		if seconds, ok := mediatime.Seconds(data, candidate); ok {
			return seconds
		}
	}
	return audioSeconds(data, "")
}
