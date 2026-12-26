// Package quality has our AI watch a finished clip once the person has it,
// for the faults that make a video look broken: hands with the wrong number of
// fingers, text that is gibberish, a face that turns into another person, a
// mouth that freezes while speech plays. What it finds is kept on the job; the
// clip is never held back or made again for it (see transform/check.go).
package quality

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"google.golang.org/genai"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/safenet"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// MaxClipBytes is the largest clip checked. A 15 s clip in Kling's higher
// quality tier is often over 20 MB; the Gemini client uploads those rather than
// sending them inline. A bigger clip is passed through unchecked rather than held up.
const MaxClipBytes = 64 << 20

const (
	maxProblems    = 4
	maxProblemText = 160
)

// Verdict is what the model saw. Score runs from 1 (unusable) to 10 (looks filmed).
type Verdict = transform.Verdict

// Model is the part of the Gemini client the check uses.
type Model interface {
	GenerateJSONFromMedia(ctx context.Context, system, user string, media []gemini.Media, schema *genai.Schema) ([]byte, gemini.Usage, error)
}

// Fetcher downloads a finished clip with a size limit.
type Fetcher interface {
	Fetch(ctx context.Context, rawURL string, maxBytes int64) ([]byte, error)
}

// Checker watches clips.
type Checker struct {
	Model   Model
	Fetcher Fetcher
	// Face returns a photo of the person a job's clip must show, or "" when
	// it has no saved cast. The clip is then compared with it.
	Face func(ctx context.Context, job jobs.Job) string
}

// maxFaceBytes bounds the cast photo sent with a clip.
const maxFaceBytes = 10 << 20

// lowScore is where a clip with a named fault is broken whatever else the
// model said about it.
const lowScore = 4

const faceNote = "\nThe second file is a photo of the person this clip must show. If the person in the clip is clearly someone else, or turns into someone else, mark it broken and name the second."

const system = `You check AI-generated video clips before a customer sees them.
Mark the clip broken only for faults a viewer would notice at once:
- hands or fingers that are malformed, merge, or have the wrong count
- written text, signs or labels that are gibberish or melt
- a person's face or body changing into a different person, mid-clip or from one cut to the next
- limbs or objects that pass through each other or appear and vanish
- a mouth frozen or moving with no relation to the speech
- the clip freezing, flashing, or being mostly black
Small softness, ordinary camera motion, or a style choice is not a fault.
Mark it broken whenever you can name the second a listed fault happens. Taste is not a fault; a fault you can point to is.`

func schema() *genai.Schema {
	low, high := float64(1), float64(10)
	most := int64(maxProblems)
	length := int64(maxProblemText)
	return &genai.Schema{
		Type: genai.TypeObject,
		Properties: map[string]*genai.Schema{
			"has_problems": {Type: genai.TypeBoolean, Description: "true only when the clip has one of the listed faults"},
			"score":        {Type: genai.TypeInteger, Minimum: &low, Maximum: &high, Description: "1 unusable, 10 looks filmed"},
			"problems": {
				Type: genai.TypeArray, MaxItems: &most,
				Items:       &genai.Schema{Type: genai.TypeString, MaxLength: &length},
				Description: "each fault in a few plain words, with the second it happens",
			},
		},
		Required: []string{"has_problems", "score", "problems"},
	}
}

// Check watches the clip at url, made for job. A clip that cannot be fetched
// or checked returns an error and is passed through as it is.
// A clip where the person says words is held to the talking rules, so lips
// that drift from the words are caught on every model, not only Kling.
func (c Checker) Check(ctx context.Context, job jobs.Job, url string) (Verdict, error) {
	rules := system
	if req, err := generate.ParseArgs(job.Input); err == nil && req.Speaks() {
		rules = talkSystem
	}
	return c.watch(ctx, job, url, rules, intent(job))
}

// talkSystem checks a talking clip for what the client saw most: a mouth that
// does not follow the words.
const talkSystem = `You check an AI-generated clip of a person talking, with its sound, before a customer sees it.
Mark the clip broken only for faults a viewer would notice at once:
- the lips do not follow the words: they open on silence, stay shut while words are heard, or lag behind the speech
- the mouth, teeth or chin blur, smear, flicker or change shape unnaturally
- the face changes into a different person, or the eyes stare without ever blinking
- hands or fingers that are malformed, merge, or have the wrong count
- the clip freezing, flashing, or being mostly black
Ordinary head movement, a plain background or soft focus are not faults.
Mark it broken whenever you can name the second a listed fault happens. Taste is not a fault; a fault you can point to is.`

// CheckTalk watches a talking clip for lips that do not match the speech.
func (c Checker) CheckTalk(ctx context.Context, job jobs.Job, url string) (Verdict, error) {
	return c.watch(ctx, job, url, talkSystem, "Watch and listen to this clip of a person talking. Check it.")
}

// face fetches the photo of who the clip must show. Anything wrong with it
// (no cast, a dead link, not a picture) leaves the clip checked on its own.
func (c Checker) face(ctx context.Context, job jobs.Job) (gemini.Media, bool) {
	if c.Face == nil {
		return gemini.Media{}, false
	}
	url := c.Face(ctx, job)
	if url == "" {
		return gemini.Media{}, false
	}
	data, err := c.Fetcher.Fetch(ctx, url, maxFaceBytes)
	if err != nil {
		return gemini.Media{}, false
	}
	switch mime := http.DetectContentType(data); mime {
	case "image/jpeg", "image/png", "image/webp":
		return gemini.Media{Data: data, MIME: mime}, true
	}
	return gemini.Media{}, false
}

func (c Checker) watch(ctx context.Context, job jobs.Job, url, rules, about string) (Verdict, error) {
	data, err := c.Fetcher.Fetch(ctx, url, MaxClipBytes)
	if err != nil {
		return Verdict{}, fmt.Errorf("fetch clip: %w", err)
	}
	mime, err := safenet.SniffVideo(data)
	if err != nil {
		return Verdict{}, fmt.Errorf("clip type: %w", err)
	}
	media := []gemini.Media{{Data: data, MIME: mime}}
	if photo, ok := c.face(ctx, job); ok {
		media = append(media, photo)
		about += faceNote
	}
	raw, _, err := c.Model.GenerateJSONFromMedia(ctx, rules, about, media, schema())
	if err != nil {
		return Verdict{}, fmt.Errorf("check clip: %w", err)
	}
	return Decode(raw)
}

// intent tells the model what the clip was meant to show, so it can tell a
// fault from what was asked for.
func intent(job jobs.Job) string {
	if sent := transform.SentPrompts(job); len(sent) > 0 {
		var b strings.Builder
		b.WriteString("The clip was made from this direction. Check it.\n")
		for i, prompt := range sent {
			fmt.Fprintf(&b, "Shot %d: %s\n", i+1, prompt)
		}
		return b.String()
	}
	req, err := generate.ParseArgs(job.Input)
	if err != nil || len(req.Scenes) == 0 {
		return "Check this clip."
	}
	var b strings.Builder
	b.WriteString("The clip was made from this direction. Check it.\n")
	for i, scene := range req.Scenes {
		fmt.Fprintf(&b, "Shot %d (%d s): %s\n", i+1, scene.Seconds, scene.Prompt)
	}
	return b.String()
}

// Decode reads the model's answer. A broken verdict must name a problem, so a
// bare "broken" with nothing said never costs a remake.
func Decode(raw []byte) (Verdict, error) {
	var answer struct {
		HasProblems bool     `json:"has_problems"`
		Score       float64  `json:"score"`
		Problems    []string `json:"problems"`
	}
	if err := json.Unmarshal(raw, &answer); err != nil {
		return Verdict{}, fmt.Errorf("read verdict: %w", err)
	}
	v := Verdict{Score: min(max(int(answer.Score), 1), 10)}
	for _, p := range answer.Problems {
		p = strings.TrimSpace(p)
		if p == "" || len(v.Problems) == maxProblems {
			continue
		}
		if len(p) > maxProblemText {
			p = strings.ToValidUTF8(p[:maxProblemText], "")
		}
		v.Problems = append(v.Problems, p)
	}
	v.Broken = (answer.HasProblems || v.Score <= lowScore) && len(v.Problems) > 0
	if !v.Broken {
		v.Problems = nil
	}
	return v, nil
}
