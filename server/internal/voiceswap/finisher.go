package voiceswap

import (
	"context"
	"errors"

	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
)

const (
	maxClip  = 200 << 20
	maxVoice = 50 << 20
	clipName = "Video clip"
	// sampleSeconds is how much of a recording is cloned. ElevenLabs asks for
	// one to two minutes and gains nothing past three.
	sampleSeconds = 120
)

// Files loads a person's saved recording and keeps the finished clip as theirs.
type Files interface {
	Load(ctx context.Context, userID, id string, max int64) ([]byte, string, error)
	ReplaceVideo(ctx context.Context, userID, jobID, name string, data []byte) (media.Descriptor, error)
}

// Fetcher downloads the clip the video model made.
type Fetcher interface {
	Fetch(ctx context.Context, rawURL string, maxBytes int64) ([]byte, error)
}

// Voices is what the swap needs from ElevenLabs.
type Voices interface {
	On(ctx context.Context) bool
	Voice(ctx context.Context, name string, sample func() ([]byte, error)) (string, error)
	Convert(ctx context.Context, voiceID string, sound []byte) ([]byte, error)
}

// Swapper swaps the voice on a delivered clip. A clip keeps the video model's
// own voice when no ElevenLabs key is saved, it has no spoken words, or the
// person saved no recording. When a step fails the clip is also kept as the
// model made it: a clip is never lost to its voice.
type Swapper struct {
	Voices Voices
	Files  Files
	Fetch  Fetcher
	// SoundOf takes the sound out of a clip, Level cleans a voice recording
	// and cuts it to a length, and Mix lays new sound under the picture.
	SoundOf func(ctx context.Context, video []byte) ([]byte, error)
	Level   func(ctx context.Context, sound []byte, longest float64) ([]byte, error)
	Mix     media.Mixer
}

func (f Swapper) ready() bool {
	return f.Voices != nil && f.Files != nil && f.Fetch != nil && f.SoundOf != nil && f.Level != nil && f.Mix != nil
}

// Wanted implements transform.VoiceSwapper.
func (f Swapper) Wanted(ctx context.Context, job jobs.Job) bool {
	if !f.ready() || job.Type != generate.JobType {
		return false
	}
	req, err := generate.ParseArgs(job.Input)
	return err == nil && req.VoiceMediaID != "" && req.Heard() && f.Voices.On(ctx)
}

// Swap implements transform.VoiceSwapper. The new clip takes the place of the
// job's stored copy, so wherever the clip is played from next, this is the one.
func (f Swapper) Swap(ctx context.Context, job jobs.Job, url string) error {
	if !f.Wanted(ctx, job) {
		return nil
	}
	req, err := generate.ParseArgs(job.Input)
	if err != nil {
		return err
	}
	video, err := f.Fetch.Fetch(ctx, url, maxClip)
	if err != nil {
		return err
	}
	spoken, err := f.SoundOf(ctx, video)
	if err != nil {
		return err
	}
	voice, err := f.Voices.Voice(ctx, VoiceName(req.VoiceMediaID), func() ([]byte, error) {
		recording, _, err := f.Files.Load(ctx, job.UserID, req.VoiceMediaID, maxVoice)
		if err != nil {
			return nil, err
		}
		return f.Level(ctx, recording, sampleSeconds)
	})
	if err != nil {
		return err
	}
	theirs, err := f.Voices.Convert(ctx, voice, spoken)
	if err != nil {
		return err
	}
	swapped, err := f.Mix(ctx, video, theirs)
	if err != nil {
		return err
	}
	if len(swapped) == 0 {
		return errors.New("voiceswap: the clip came back empty")
	}
	_, err = f.Files.ReplaceVideo(ctx, job.UserID, job.ID, clipName, swapped)
	return err
}

// VoiceName is the name a person's clone is saved under: their recording's id
// and nothing about them.
func VoiceName(voiceMediaID string) string { return "bs-" + voiceMediaID }
