package quality

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	"google.golang.org/genai"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
)

// MaxStillBytes is the largest still checked. A 1K photo is well under this.
const MaxStillBytes = 12 << 20

// MinStillScore is the lowest realism score a still passes with.
const MinStillScore = 6

const stillSystem = `You look at a photo that will become the first frame of a short social video, before any video is made.
It must pass for an ordinary photo a real person took on a phone. Fail it for any of:
- skin that is glossy, waxy, airbrushed or plastic, or a face that looks like a 3D render or a painting
- hands or fingers that are malformed or have the wrong count
- written text, signs or labels anywhere, gibberish or not, or any logo
- more than one copy of the same person, or body parts that merge or are missing
- a frame, border, watermark, collage or split screen
- polished studio or "cinematic" lighting that no phone photo would have
Ordinary softness, noise, plain rooms and imperfect framing are good, not faults.`

func stillSchema() *genai.Schema {
	low, high := float64(1), float64(10)
	return &genai.Schema{
		Type: genai.TypeObject,
		Properties: map[string]*genai.Schema{
			"looks_real": {Type: genai.TypeBoolean, Description: "true when it passes for a real phone photo with none of the faults"},
			"score":      {Type: genai.TypeInteger, Minimum: &low, Maximum: &high, Description: "1 obviously AI, 10 indistinguishable from a phone photo"},
		},
		Required: []string{"looks_real", "score"},
	}
}

// Stills checks drawn stills before they are turned into video.
type Stills struct {
	Model   Model
	Fetcher Fetcher
}

// Check says whether the still at url passes for a real photo of look. An
// error means it could not be checked; the caller keeps the still.
func (s Stills) Check(ctx context.Context, url, look string) (bool, error) {
	data, err := s.Fetcher.Fetch(ctx, url, MaxStillBytes)
	if err != nil {
		return false, fmt.Errorf("fetch still: %w", err)
	}
	mime := http.DetectContentType(data)
	if mime != "image/jpeg" && mime != "image/png" && mime != "image/webp" {
		return false, fmt.Errorf("still type %q", mime)
	}
	raw, _, err := s.Model.GenerateJSONFromMedia(ctx, stillSystem, "It was meant to show: "+look, []gemini.Media{{Data: data, MIME: mime}}, stillSchema())
	if err != nil {
		return false, fmt.Errorf("check still: %w", err)
	}
	return DecodeStill(raw)
}

// DecodeStill reads the model's answer. A still passes only when the model
// says it looks real and scores it high enough, so a half answer never
// passes a fake-looking photo.
func DecodeStill(raw []byte) (bool, error) {
	var answer struct {
		LooksReal bool    `json:"looks_real"`
		Score     float64 `json:"score"`
	}
	if err := json.Unmarshal(raw, &answer); err != nil {
		return false, fmt.Errorf("read still verdict: %w", err)
	}
	return answer.LooksReal && int(answer.Score) >= MinStillScore, nil
}
