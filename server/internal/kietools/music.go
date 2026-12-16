package kietools

import (
	"context"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// JobMusic makes background music for a video: one request, two tracks.
const JobMusic = "music"

// ModelMusic is KIE's Suno music task. The Suno version goes inside the input.
const ModelMusic = "ai-music-api/generate"

// musicVersion is the Suno model asked for. KIE lists V4 to V5_5 as
// discontinued (docs read 15 Dec 2026).
const musicVersion = "V6"

const (
	// MaxMusicRunes is the longest description of the music.
	MaxMusicRunes = 400
	// MinMusicSeconds and MaxMusicSeconds are the lengths KIE can make.
	MinMusicSeconds = 10
	MaxMusicSeconds = 360
)

// Music is a description of background music and how long it should play.
type Music struct {
	Style   string
	Seconds int
}

func ParseMusic(args map[string]any) (Music, error) {
	if err := checkArgs(args, "style", "seconds"); err != nil {
		return Music{}, err
	}
	var m Music
	var err error
	if m.Style, err = text(args, "style", MaxMusicRunes, true); err != nil {
		return Music{}, err
	}
	n, ok := args["seconds"].(float64)
	if !ok || n != float64(int(n)) || int(n) < MinMusicSeconds || int(n) > MaxMusicSeconds {
		return Music{}, invalid("seconds must be a whole number from %d to %d", MinMusicSeconds, MaxMusicSeconds)
	}
	m.Seconds = int(n)
	return m, nil
}

// BuildMusic implements transform.Builder for background music. It is always
// instrumental: words in the music would fight the video's own voice.
func (b Builder) BuildMusic(_ context.Context, job jobs.Job) (transform.Prepared, error) {
	req, err := ParseMusic(job.Input)
	if err != nil {
		return transform.Prepared{}, badRequest
	}
	return transform.Prepared{Model: ModelMusic, Input: map[string]any{
		"custom_mode":  true,
		"instrumental": true,
		"model":        musicVersion,
		"title":        "Background music",
		"style":        req.Style,
		"duration":     req.Seconds,
	}}, nil
}
