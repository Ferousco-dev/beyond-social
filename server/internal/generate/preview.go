package generate

import (
	"context"
	"fmt"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

// Preview is what a checked clip sends to the video model, word for word,
// shown to the person before they pay for it.
type Preview struct {
	Model       string `json:"model"`
	Prompt      string `json:"prompt"`
	Seconds     int    `json:"seconds"`
	AspectRatio string `json:"aspect_ratio"`
	Resolution  string `json:"resolution"`
	Sound       bool   `json:"sound"`
	// ImageMediaIDs are the pictures sent, in the order the prompt numbers them.
	ImageMediaIDs []string `json:"image_media_ids"`
	// VoiceMediaID is the recording sent, or "" when the model picks a voice.
	VoiceMediaID string `json:"voice_media_id"`
	// ReferenceMediaID is the video a short piece is sent from, or "".
	ReferenceMediaID string  `json:"reference_media_id"`
	ReferenceStart   float64 `json:"reference_start"`
	ReferenceSeconds int     `json:"reference_seconds"`
	// Camera and Manner are the two parts of the prompt the person can put in
	// their own words, as they stand now. Manner is "" when nobody is seen.
	Camera string `json:"camera"`
	Manner string `json:"manner"`
}

// Preview builds the clip with the same Builder that makes it, from the same
// arguments its job would carry, but uploads nothing and asks no model. Only a
// checked clip has a preview: any other is still written by the director.
func (s *Service) Preview(ctx context.Context, b Builder, userID string, r Request) (Preview, error) {
	if r.OnScreen == "" {
		return Preview{}, fmt.Errorf("%w: only a checked clip can be shown before it is made", ErrInvalid)
	}
	if err := r.Validate(); err != nil {
		return Preview{}, err
	}
	r.Engine = s.choose(ctx, r)
	b.Director, b.Hero = nil, nil
	b.Pictures, b.Uploader = previewFiles{from: b.Pictures, voice: r.VoiceMediaID}, namedOnly{}
	if b.Level != nil {
		b.Level = func(_ context.Context, sound []byte, _ float64) ([]byte, error) { return sound, nil }
	}
	if b.Reference != nil {
		b.Moves = b.Pictures.Load
		b.Reference = func(context.Context, []byte, float64, float64) ([]byte, error) { return nil, nil }
	}
	made, err := b.Build(ctx, jobs.Job{ID: "preview", UserID: userID, Input: r.Args()})
	if err != nil {
		return Preview{}, err
	}
	out := Preview{Model: made.Model, Seconds: r.TotalSeconds(), Sound: r.Sound, ImageMediaIDs: []string{}, Camera: cameraOf(r), Manner: mannerOf(r)}
	out.Prompt, _ = made.Input["prompt"].(string)
	out.AspectRatio, _ = made.Input["aspect_ratio"].(string)
	out.Resolution, _ = made.Input["resolution"].(string)
	for _, field := range []string{"first_frame_url", "image_urls", "reference_image_urls"} {
		switch sent := made.Input[field].(type) {
		case string:
			out.ImageMediaIDs = append(out.ImageMediaIDs, mediaIDOf(sent))
		case []string:
			for _, name := range sent {
				out.ImageMediaIDs = append(out.ImageMediaIDs, mediaIDOf(name))
			}
		}
	}
	if voices, _ := made.Input["reference_audio_urls"].([]string); len(voices) > 0 {
		out.VoiceMediaID = mediaIDOf(voices[0])
	}
	if pieces, _ := made.Input["reference_video_urls"].([]string); len(pieces) > 0 {
		out.ReferenceMediaID, out.ReferenceStart = mediaIDOf(pieces[0]), r.ReferenceStart
		out.ReferenceSeconds = ReferenceSeconds(r.TotalSeconds())
	}
	return out, nil
}

// previewFiles reads only the voice, whose length decides whether it is sent.
// The caller has already checked that every file is the person's own.
type previewFiles struct {
	from  Pictures
	voice string
}

func (p previewFiles) Load(ctx context.Context, userID, id string, limit int64) ([]byte, string, error) {
	if id != p.voice {
		return nil, "image/jpeg", nil
	}
	return p.from.Load(ctx, userID, id, limit)
}

// namedOnly stands in for the video service's storage: a file's own name is
// where it would have gone, and nothing leaves the server.
type namedOnly struct{}

func (namedOnly) Upload(_ context.Context, fileName, _ string, _ []byte) (string, error) {
	return fileName, nil
}

func mediaIDOf(fileName string) string {
	id, _, _ := strings.Cut(fileName, ".")
	return id
}
