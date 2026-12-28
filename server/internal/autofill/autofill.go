// Package autofill turns one sentence about a video into the whole brief the
// video form asks for: what it is for, who it is for, the length, the look, the
// script, and which of the person's saved assets to use. Every answer is
// checked against the form's own options and the person's own library, so the
// model can suggest but never invent a choice the form cannot show.
package autofill

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"github.com/Ferousco-dev/beyond-social/server/internal/scenes"
	"google.golang.org/genai"
)

// MaxIdeaRunes bounds what the script is written from: what the person types,
// plus how the reference video they picked is built.
const MaxIdeaRunes = 4000

// A chosen length may be any whole number of seconds in this range; the model,
// when it picks one itself, still picks from Lengths.
const (
	MinSeconds = 5
	MaxSeconds = 180
)

// The files a person may attach to their idea. They travel to the model
// inline in one request, so together they stay under what it accepts.
const (
	MaxAttachments     = 3
	MaxAttachmentBytes = 18 << 20
)

var (
	ErrInvalid = errors.New("invalid idea")
	// ErrAttachment means an attached file could not be read: not theirs, not
	// uploaded, too big, or not a picture or a video. Nothing was charged.
	ErrAttachment = errors.New("attachment unusable")
	// ErrUnavailable means the model could not answer; the person fills the form themselves.
	ErrUnavailable = errors.New("autofill unavailable")
)

// The form's options. The model must pick from these.
var (
	Purposes     = []string{"promotion", "brand-awareness", "education", "product-demonstration", "other"}
	Platforms    = []string{"TikTok", "Instagram Reels"}
	Lengths      = []int{5, 8, 10, 15, 30, 60, 90, 120, 180}
	Styles       = []string{"Bright and clean", "Cinematic", "Handheld, UGC feel", "Minimal studio", "Warm and natural", "Bold and high energy"}
	Environments = []string{"Home", "Studio", "Office", "Outdoors", "Cafe", "Gym", "Store front"}
	ContentKinds = []string{"Human-led", "Product-focused", "Mixed"}
	Tones        = []string{"Natural", "Energetic", "Calm", "Authoritative", "Playful"}
	Genders      = []string{"any", "female", "male"}
	Ages         = []string{"13-17", "18-24", "25-34", "35-44", "45-54", "55+"}
	SpeakerModes = []string{"single", "conversation"}
	CTAs         = []string{"Follow for more", "Contact me", "Shop now, link in bio", "Book a call", "Visit our website", "Comment below", "Send me a DM", ""}
)

// HookKind is a kind of opening a person can ask for. The key travels from
// the form; the rule tells the model what that opening is.
type HookKind struct {
	Key  string
	Rule string
}

// HookKinds are the openings a person can choose. Choosing none lets the
// model pick the one that suits the idea.
var HookKinds = []HookKind{
	{"question", "open on a question the viewer is already asking themselves, said or shown in the first second"},
	{"bold-claim", "open on one short, confident claim that sounds almost too strong to be true"},
	{"problem", "open on the problem shown up close, at the moment it is most annoying"},
	{"before-after", "open on the finished result first, then cut back to how it looked before"},
	{"story", "open in the middle of a personal moment, as if a friend is telling what just happened to them"},
	{"list", "open by promising a number of things, such as three mistakes or five tips, and keep that promise"},
	{"myth", "open by naming something many people believe and saying plainly that it is wrong"},
}

// hookRule finds a hook kind. An empty key is the model's choice.
func hookRule(key string) (string, bool) {
	if key == "" {
		return "", true
	}
	for _, k := range HookKinds {
		if k.Key == key {
			return k.Rule, true
		}
	}
	return "", false
}

// Audience is who the video is for.
type Audience struct {
	Gender    string   `json:"gender"`
	Ages      []string `json:"ages"`
	Interests []string `json:"interests"`
}

// Brief is every answer the form takes, ready to drop into it.
type Brief struct {
	Title              string   `json:"title"`
	Objective          string   `json:"objective"`
	Purpose            string   `json:"purpose"`
	Audience           Audience `json:"audience"`
	Product            string   `json:"product"`
	Language           string   `json:"language"`
	Platform           string   `json:"platform"`
	Seconds            int      `json:"seconds"`
	VisualStyle        string   `json:"visual_style"`
	Environment        string   `json:"environment"`
	ContentKind        string   `json:"content_kind"`
	Hook               string   `json:"hook"`
	Scenes             string   `json:"scenes"`
	Dialogue           string   `json:"dialogue"`
	Tone               string   `json:"tone"`
	CTA                string   `json:"cta"`
	SpeakerMode        string   `json:"speaker_mode"`
	FaceAssetID        string   `json:"face_asset_id"`
	VoiceAssetID       string   `json:"voice_asset_id"`
	ProductAssetID     string   `json:"product_asset_id"`
	EnvironmentAssetID string   `json:"environment_asset_id"`
	// Continuity and Shots are the planned cuts of a clip of 15 seconds or
	// less (package scenes). Empty when the plan did not hold together; the
	// clip is then made from the brief as one shot, as before.
	Continuity string        `json:"continuity"`
	Shots      []scenes.Shot `json:"shots"`
	// FirstFrameMediaID is an attached picture the video should open on, so
	// the real product or person is on screen instead of a guess. Empty when
	// nothing was attached or no picture suits an opening shot.
	FirstFrameMediaID string `json:"first_frame_media_id"`
	// Seen says what the model saw in each attached file, in the order given.
	Seen []Seen `json:"seen"`
	// Openings are other ways to open the same clip, to make versions and see
	// which one people watch. Each replaces the hook and the first shot only.
	// Empty when the clip has no planned shots.
	Openings []Opening `json:"openings"`
}

// Opening is another first moment for a planned clip.
type Opening struct {
	Hook   string `json:"hook"`
	Action string `json:"action"`
	Says   string `json:"says"`
}

// Seen is what one attached file shows, as the model described it.
type Seen struct {
	MediaID string `json:"media_id"`
	Kind    string `json:"kind"`
	About   string `json:"about"`
}

// Library is the part of the asset library autofill reads.
type Library interface {
	List(ctx context.Context, userID string) ([]assetlib.Asset, error)
	ListGroups(ctx context.Context, userID string) ([]assetlib.Group, error)
}

// Model is the Gemini call; tests inject a stub.
type Model interface {
	GenerateJSON(ctx context.Context, system, user string, schema *genai.Schema) ([]byte, gemini.Usage, error)
	GenerateJSONFromMedia(ctx context.Context, system, user string, media []gemini.Media, schema *genai.Schema) ([]byte, gemini.Usage, error)
}

// Uploads reads a file the person uploaded, refusing anyone else's, checking
// the bytes are what the upload claimed, and refusing more than max bytes.
type Uploads interface {
	Load(ctx context.Context, userID, id string, max int64) ([]byte, string, error)
}

type Service struct {
	model   Model
	library Library
	uploads Uploads
	pages   Pages
}

func NewService(model Model, library Library) *Service {
	return &Service{model: model, library: library}
}

// WithUploads lets ideas carry pictures and videos for the model to look at.
// Without it an idea with files is refused.
func (s *Service) WithUploads(uploads Uploads) *Service {
	s.uploads = uploads
	return s
}

// Fill writes a brief for one idea, choosing only from the person's own assets.
// A non-zero seconds fixes the length, and the script is written to fit it;
// zero lets the model choose. Attachments are ids of pictures or videos the
// person uploaded: the model looks at each, and the brief is written to match
// what they show.
// A hook kind from HookKinds sets how the video opens; empty lets the model
// choose.
func (s *Service) Fill(ctx context.Context, userID, idea string, seconds int, attachments []string, hook string) (Brief, error) {
	idea = strings.TrimSpace(idea)
	hookText, known := hookRule(hook)
	if !known {
		return Brief{}, fmt.Errorf("%w: unknown kind of hook", ErrInvalid)
	}
	if idea == "" || utf8.RuneCountInString(idea) > MaxIdeaRunes {
		return Brief{}, fmt.Errorf("%w: describe the video in up to %d characters", ErrInvalid, MaxIdeaRunes)
	}
	if seconds != 0 && (seconds < MinSeconds || seconds > MaxSeconds) {
		return Brief{}, fmt.Errorf("%w: a video runs %d seconds to %d minutes", ErrInvalid, MinSeconds, MaxSeconds/60)
	}
	files, err := s.attached(ctx, userID, attachments)
	if err != nil {
		return Brief{}, err
	}
	assets, groups := s.libraryFor(ctx, userID)
	industry := industryFrom(ctx)
	user := businessLine(industry) + prompt(idea, assets, groups)
	rules := scriptRules(industry)
	if page := s.linkedPage(ctx, idea); page != "" {
		user += "\n" + page
		rules += pageRules
	}
	episode, inSeries := EpisodeFrom(ctx)
	if inSeries {
		user += episode.prompt()
		rules += episodeRules
	}
	if seconds > 0 {
		user += fmt.Sprintf("\nThe person chose exactly %d seconds. Set \"seconds\" to %d and write the hook, scenes and dialogue to fill that length: about %d spoken words, and about one scene for every 5 seconds.\n",
			seconds, seconds, int(float64(seconds)*2.5))
	}
	if hookText != "" {
		user += "\nThe person chose how the video opens. The \"hook\" and shot 1 must " + hookText +
			". The \"openings\" are two other kinds of hook, for comparison.\n"
	}
	var raw []byte
	if len(files) == 0 {
		raw, _, err = s.model.GenerateJSON(gemini.Tag(ctx, "autofill"), rules, user, schema())
	} else {
		media := make([]gemini.Media, len(files))
		for i, f := range files {
			media[i] = f.media
		}
		raw, _, err = s.model.GenerateJSONFromMedia(gemini.Tag(ctx, "autofill"), rules+attachedRules, user+listFiles(files), media, withSeen(schema()))
	}
	if err != nil {
		return Brief{}, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	var b Brief
	if err := json.Unmarshal(raw, &b); err != nil {
		return Brief{}, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	b = Clean(b, assets)
	b.Seen, b.FirstFrameMediaID = readSeen(raw, files)
	if seconds > 0 {
		b.Seconds = seconds
	}
	b = planShots(b)
	if inSeries {
		b.Continuity = episode.Look
	}
	return b, nil
}
