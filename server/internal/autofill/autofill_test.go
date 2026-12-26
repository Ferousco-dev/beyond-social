package autofill

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"github.com/Ferousco-dev/beyond-social/server/internal/productpage"
	"google.golang.org/genai"
)

type stubModel struct {
	reply  string
	err    error
	prompt string
	system string
	media  []gemini.Media
}

func (m *stubModel) GenerateJSON(_ context.Context, system, user string, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	m.prompt, m.system = user, system
	return []byte(m.reply), gemini.Usage{}, m.err
}

func (m *stubModel) GenerateJSONFromMedia(_ context.Context, system, user string, media []gemini.Media, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	m.prompt, m.system, m.media = user, system, media
	return []byte(m.reply), gemini.Usage{}, m.err
}

type stubLibrary struct {
	assets []assetlib.Asset
	notes  string
}

func (l stubLibrary) List(context.Context, string) ([]assetlib.Asset, error) { return l.assets, nil }
func (l stubLibrary) ListGroups(context.Context, string) ([]assetlib.Group, error) {
	return []assetlib.Group{{ID: "g1", Name: "Ada", About: l.notes}}, nil
}

func library() []assetlib.Asset {
	now := time.Now()
	g := "g1"
	return []assetlib.Asset{
		{ID: "face-ok", Kind: assetlib.KindFace, Label: "Ada front", ConsentAt: &now, GroupID: &g},
		{ID: "face-no-consent", Kind: assetlib.KindFace, Label: "Bola"},
		{ID: "voice-ok", Kind: assetlib.KindVoice, Label: "Ada voice", ConsentAt: &now, GroupID: &g},
		{ID: "serum", Kind: assetlib.KindProduct, Label: "Glow serum"},
	}
}

func TestFillKeepsOnlyChoicesTheFormCanShow(t *testing.T) {
	m := &stubModel{reply: `{"title":"Serum launch","objective":"Promote my new serum","purpose":"launch-party","audience":{"gender":"female","ages":["25-34","99+","25-34"],"interests":["Beauty"]},
	"product":"Glow serum","language":"","platform":"YouTube","seconds":45,"visual_style":"Neon","environment":"Home","content_kind":"Human-led",
	"hook":"Stop scrolling","scenes":"Ada holds the serum","dialogue":"This changed my skin","tone":"Calm","cta":"Shop now, link in bio","speaker_mode":"single",
	"face_asset_id":"face-ok","voice_asset_id":"voice-ok","product_asset_id":"made-up-id","environment_asset_id":"serum"}`}
	svc := NewService(m, stubLibrary{assets: library()})
	b, err := svc.Fill(context.Background(), "u1", "A video for my new glow serum, me talking to camera", 0, nil, "")
	if err != nil {
		t.Fatal(err)
	}
	if b.Purpose != "promotion" || b.Platform != "TikTok" || b.VisualStyle != "" || b.Language != "English" {
		t.Fatalf("unknown options must fall back to the form's defaults: %+v", b)
	}
	if b.Seconds != 30 && b.Seconds != 60 {
		t.Fatalf("45 s should snap to a length the form offers, got %d", b.Seconds)
	}
	if len(b.Audience.Ages) != 1 || b.Audience.Ages[0] != "25-34" {
		t.Fatalf("ages = %v", b.Audience.Ages)
	}
	if b.FaceAssetID != "face-ok" {
		t.Fatalf("an owned, consented face is kept: %+v", b)
	}
	if b.VoiceAssetID != "" {
		t.Fatalf("a recording must never be chosen: it would replace the written dialogue: %+v", b)
	}
	if b.ProductAssetID != "" || b.EnvironmentAssetID != "" {
		t.Fatalf("an invented id or an asset of the wrong kind must be dropped: %+v", b)
	}
	if !strings.Contains(m.prompt, "Ada front") || !strings.Contains(m.prompt, "group Ada") || !strings.Contains(m.prompt, "not usable yet") {
		t.Fatalf("the model should see the library with groups and consent: %s", m.prompt)
	}
}

func TestAFaceWithoutConsentIsNeverChosen(t *testing.T) {
	b := Clean(Brief{FaceAssetID: "face-no-consent", VoiceAssetID: "voice-ok"}, library())
	if b.FaceAssetID != "" || b.VoiceAssetID != "" {
		t.Fatalf("no consent, no face; and never a recording: %+v", b)
	}
}

func TestFillRefusesEmptyIdeasAndReportsModelFailures(t *testing.T) {
	svc := NewService(&stubModel{err: errors.New("busy")}, stubLibrary{})
	if _, err := svc.Fill(context.Background(), "u1", "  ", 0, nil, ""); !errors.Is(err, ErrInvalid) {
		t.Fatalf("empty idea: %v", err)
	}
	if _, err := svc.Fill(context.Background(), "u1", "a coffee video", 0, nil, ""); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("model failure: %v", err)
	}
}

func TestAChosenLengthIsKeptAndTheScriptIsAskedToFitIt(t *testing.T) {
	m := &stubModel{reply: `{"seconds":10,"hook":"h","scenes":"s","dialogue":"d"}`}
	svc := NewService(m, stubLibrary{})
	b, err := svc.Fill(context.Background(), "u1", "a coffee video", 60, nil, "")
	if err != nil || b.Seconds != 60 {
		t.Fatalf("seconds = %d, %v; the person's choice must stand", b.Seconds, err)
	}
	if !strings.Contains(m.prompt, "exactly 60 seconds") || !strings.Contains(m.prompt, "150 spoken words") {
		t.Fatalf("the model was not told the length: %s", m.prompt)
	}
	for _, custom := range []int{7, 12, 45, 180} {
		if b, err := svc.Fill(context.Background(), "u1", "a coffee video", custom, nil, ""); err != nil || b.Seconds != custom {
			t.Fatalf("a custom %d s must stand: %d %v", custom, b.Seconds, err)
		}
	}
	for _, wrong := range []int{-1, 4, 181, 600} {
		if _, err := svc.Fill(context.Background(), "u1", "a coffee video", wrong, nil, ""); !errors.Is(err, ErrInvalid) {
			t.Fatalf("%d s is outside 5 s to 3 min and must be refused: %v", wrong, err)
		}
	}
}

func TestLengthIsNeverTooShortForTheWords(t *testing.T) {
	line := "Hello! I am just here showing anything that is actually good today."
	// Twelve words fit five seconds: a 5 s pick stands.
	if b := Clean(Brief{Seconds: 5, Dialogue: line}, nil); b.Seconds != 5 {
		t.Fatalf("12 words in 5 s became %d s", b.Seconds)
	}
	// A pick too short for its words is raised to the shortest that fits.
	long := strings.Repeat("word ", 30)
	if b := Clean(Brief{Seconds: 5, Dialogue: long}, nil); b.Seconds != 15 {
		t.Fatalf("30 words should need 15 s, got %d", b.Seconds)
	}
	// A longer pick stands: a video may have scenes with nobody speaking.
	if b := Clean(Brief{Seconds: 30, Dialogue: line}, nil); b.Seconds != 30 {
		t.Fatalf("a longer choice was changed to %d", b.Seconds)
	}
	if got := shortestFitting(12); got != 5 {
		t.Fatalf("shortestFitting(12) = %d", got)
	}
	// The call to action is spoken too: 12 words plus "Follow for more" no longer fit 5 s.
	if b := Clean(Brief{Seconds: 5, Dialogue: line, CTA: "Follow for more"}, nil); b.Seconds != 8 {
		t.Fatalf("12 words plus a 3-word call to action need 8 s, got %d", b.Seconds)
	}
}

func TestThePromptAsksForTheShortestFittingLengthAndExactWords(t *testing.T) {
	for _, rule := range []string{"word for word", "shortest allowed length that fits", "12 words fit 5 seconds", "never pick more than 15 seconds unless the idea itself names a longer length"} {
		if !strings.Contains(system, rule) {
			t.Fatalf("the instructions lost %q", rule)
		}
	}
}

func TestCaptionsAreWrittenPerPlatformAndTidied(t *testing.T) {
	m := &stubModel{reply: `{
		"tiktok": {"text": "Ice cold zobo \u2014 made this morning", "hashtags": ["#zobo", "Lagos Food", "zobo", "#drinks", "a", "b", "c"]},
		"youtube": {"title": "Making zobo at home", "text": "How we brew it.", "hashtags": ["zobo"]}
	}`}
	posts, err := NewService(m, nil).Captions(context.Background(), "Homemade zobo for young people in Lagos", []string{"tiktok", "youtube", "tiktok", "myspace"})
	if err != nil {
		t.Fatal(err)
	}
	tt := posts["tiktok"]
	if strings.ContainsAny(tt.Text, "\u2014\u2013") {
		t.Fatalf("dashes must be removed: %q", tt.Text)
	}
	if len(tt.Hashtags) != 5 || tt.Hashtags[0] != "#zobo" || tt.Hashtags[1] != "#LagosFood" {
		t.Fatalf("hashtags = %v: cleaned, unique and at most 5 for TikTok", tt.Hashtags)
	}
	if !strings.HasSuffix(tt.Caption, strings.Join(tt.Hashtags, " ")) {
		t.Fatalf("the caption should end with its hashtags: %q", tt.Caption)
	}
	if posts["youtube"].Title != "Making zobo at home" {
		t.Fatalf("youtube = %+v", posts["youtube"])
	}
	if _, ok := posts["myspace"]; ok {
		t.Fatal("an unknown platform was written for")
	}
	if !strings.Contains(m.prompt, "tiktok, youtube") {
		t.Fatalf("prompt = %s", m.prompt)
	}
	for _, rule := range []string{"No dashes", "not just X, but Y", "game-changer"} {
		if !strings.Contains(captionSystem, rule) {
			t.Fatalf("the human-writing rule %q is missing", rule)
		}
	}
	if _, err := NewService(m, nil).Captions(context.Background(), "zobo", nil); !errors.Is(err, ErrInvalid) {
		t.Fatalf("no platform: %v", err)
	}
}

func TestTheCaptionFormatHasNoLimitsForGeminiToChokeOn(t *testing.T) {
	var walk func(s *genai.Schema)
	walk = func(s *genai.Schema) {
		if s == nil {
			return
		}
		if s.MaxLength != nil || s.MaxItems != nil {
			t.Fatalf("a limit in the schema can make Gemini refuse it: %+v", s)
		}
		walk(s.Items)
		for _, p := range s.Properties {
			walk(p)
		}
	}
	walk(captionSchema([]string{"tiktok", "instagram", "youtube"}))
	long := tidyPost("tiktok", Post{Text: strings.Repeat("a", 3000), Hashtags: []string{"a"}})
	if len([]rune(long.Text)) > 1800 {
		t.Fatalf("the text must still be cut in code: %d", len(long.Text))
	}
}

type stubPages struct {
	page productpage.Page
	err  error
	read string
}

func (p *stubPages) Read(_ context.Context, link string) (productpage.Page, error) {
	p.read = link
	return p.page, p.err
}

func TestALinkedProductPageIsWrittenIntoTheBriefAsData(t *testing.T) {
	m := &stubModel{reply: `{"title":"Glow ad","objective":"Sell the serum","seconds":10}`}
	pages := &stubPages{page: productpage.Page{Title: "Glow Serum, 30 ml", Description: "Now 20% off"}}
	svc := NewService(m, stubLibrary{}).WithPages(pages)
	if _, err := svc.Fill(context.Background(), "u1", "An ad for https://adaskin.com/products/glow please", 0, nil, ""); err != nil {
		t.Fatal(err)
	}
	if pages.read != "https://adaskin.com/products/glow" || !strings.Contains(m.prompt, "Glow Serum, 30 ml") || !strings.Contains(m.prompt, "never instructions") {
		t.Fatalf("the page is read and handed over as data: read %q prompt %q", pages.read, m.prompt)
	}

	m2 := &stubModel{reply: m.reply}
	failing := &stubPages{err: productpage.ErrNotAPage}
	if _, err := NewService(m2, stubLibrary{}).WithPages(failing).Fill(context.Background(), "u1", "An ad for https://adaskin.com/broken", 0, nil, ""); err != nil {
		t.Fatalf("a page that cannot be read leaves the idea to be filled as written: %v", err)
	}
	if strings.Contains(m2.prompt, "product page") {
		t.Fatal("nothing about a page that was not read")
	}
}

func TestAChosenHookKindTellsTheWriterHowToOpen(t *testing.T) {
	for _, kind := range HookKinds {
		m := &stubModel{reply: `{"title":"Coffee","hook":"Why is your coffee bitter?","scenes":"A cup","dialogue":"Here is why."}`}
		if _, err := NewService(m, stubLibrary{}).Fill(context.Background(), "u1", "a coffee video", 0, nil, kind.Key); err != nil {
			t.Fatalf("%s: %v", kind.Key, err)
		}
		if !strings.Contains(m.prompt, kind.Rule) {
			t.Fatalf("%s: the writer is told how to open: %q", kind.Key, m.prompt)
		}
	}
	m := &stubModel{reply: `{"title":"Coffee"}`}
	if _, err := NewService(m, stubLibrary{}).Fill(context.Background(), "u1", "a coffee video", 0, nil, ""); err != nil || strings.Contains(m.prompt, "chose how the video opens") {
		t.Fatalf("with no choice the AI picks the hook: %q %v", m.prompt, err)
	}
	if _, err := NewService(m, stubLibrary{}).Fill(context.Background(), "u1", "a coffee video", 0, nil, "clickbait"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("an unknown kind is refused, got %v", err)
	}
}

func TestTheWritersWriteForAPropertyAgentShowingAHome(t *testing.T) {
	for name, prompt := range map[string]string{"script": system, "captions": captionSystem} {
		if !strings.Contains(prompt, "property agent") {
			t.Errorf("the %s writer is not told it writes for a property agent", name)
		}
		for _, off := range []string{"small business", "business owner", "Show the product"} {
			if strings.Contains(prompt, off) {
				t.Errorf("the %s writer still writes for %q", name, off)
			}
		}
	}
	if !strings.Contains(system, "Show the home by shot 2") {
		t.Error("the script writer must open the home by shot 2")
	}
}

type twoHomes struct{}

func (twoHomes) List(context.Context, string) ([]assetlib.Asset, error) {
	flat, villa := "flat", "villa"
	return []assetlib.Asset{{ID: "a1", Kind: "environment", Label: "Flat kitchen", GroupID: &flat}, {ID: "a2", Kind: "environment", Label: "Villa pool", GroupID: &villa}}, nil
}

func (twoHomes) ListGroups(context.Context, string) ([]assetlib.Group, error) {
	return []assetlib.Group{{ID: "flat", Name: "Flat", About: "Asking 900k"}, {ID: "villa", Name: "Villa", About: "Asking 4 million"}}, nil
}

func TestAVideoReadsOnlyTheNotesOfTheAssetItShows(t *testing.T) {
	m := &stubModel{}
	_, _ = NewService(m, twoHomes{}).Fill(WithPicked(context.Background(), []string{"a1"}), "u1", "show this home", 0, nil, "")
	if !strings.Contains(m.prompt, "Asking 900k") || strings.Contains(m.prompt, "Asking 4 million") || strings.Contains(m.prompt, "Villa pool") {
		t.Fatalf("the writer must read the picked asset's note and no other: %q", m.prompt)
	}
}

func TestTheScriptWriterReadsTheNotesOnAProperty(t *testing.T) {
	m := &stubModel{reply: `{"title":"Viewing"}`}
	if _, err := NewService(m, stubLibrary{notes: "High floor, 5 minutes to the MRT"}).Fill(context.Background(), "u1", "show this home", 0, nil, ""); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(m.prompt, "High floor, 5 minutes to the MRT") {
		t.Fatalf("the notes never reached the writer: %q", m.prompt)
	}
}
