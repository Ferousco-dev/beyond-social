package generate

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

const ladyTour = "5b7d9f1a-3c5e-4a7b-9d1f-3a5c7e9b1d43"

// withReference loads the reference as a video and everything else as before.
type withReference struct{ voiced }

func (w withReference) Load(ctx context.Context, userID, id string, limit int64) ([]byte, string, error) {
	if id == ladyTour {
		return []byte("reference video"), "video/mp4", nil
	}
	return w.voiced.Load(ctx, userID, id, limit)
}

type cutter struct {
	start, seconds float64
	calls          int
	err            error
}

func (c *cutter) cut(_ context.Context, _ []byte, start, seconds float64) ([]byte, error) {
	c.calls++
	c.start, c.seconds = start, seconds
	return []byte("clip"), c.err
}

func referencedJob(engine string, seconds int, start float64) jobs.Job {
	return jobs.Job{ID: "j1", UserID: "u1", Input: Request{
		Scenes: []Scene{{Prompt: "She walks in and points at the window\nSays: This is the living room.", Seconds: seconds}},
		Sound:  true, Engine: engine, PersonMediaID: adaPhoto, VoiceMediaID: adaVoice, PlaceMediaIDs: []string{livingRoom},
		ReferenceMediaID: ladyTour, ReferenceStart: start,
	}.Args()}
}

func referenced(t *testing.T, engine string, seconds int, start float64, c *cutter) transform.Prepared {
	t.Helper()
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: withReference{voiced{10}}, Uploader: namedUploads{}, Reference: c.cut}
	return buildWhenReady(t, b, referencedJob(engine, seconds, start))
}

func TestSeedanceIsShownTheReferenceVideoToCopyOnlyItsMoves(t *testing.T) {
	c := &cutter{}
	got := referenced(t, EngineSeedance2, 8, 12, c)
	clips, _ := got.Input["reference_video_urls"].([]string)
	if len(clips) != 1 || !strings.Contains(clips[0], ladyTour) {
		t.Fatalf("the reference video was not sent: %+v", got.Input)
	}
	if c.start != 12 || c.seconds != 8 {
		t.Fatalf("this clip's stretch of the reference is 12s for 8s, got %.0fs for %.0fs", c.start, c.seconds)
	}
	prompt, _ := got.Input["prompt"].(string)
	if !strings.Contains(prompt, "reference for movement only") || !strings.Contains(prompt, "Never copy anything it shows or says") {
		t.Fatalf("the model is not told to copy only the moves: %q", prompt)
	}
	if strings.Contains(prompt, "Hold this same distance") {
		t.Fatalf("a fixed distance fights the reference's camera moves: %q", prompt)
	}
	if pictures, _ := got.Input["reference_image_urls"].([]string); len(pictures) != 2 {
		t.Fatalf("the person and the room are still sent: %v", pictures)
	}
}

func TestAReferenceIsNeverLongerThanTheClipOrTheModelTakes(t *testing.T) {
	c := &cutter{}
	referenced(t, EngineSeedance2, 15, 0, c)
	if c.seconds != 15 {
		t.Fatalf("a 15 second clip copies 15 seconds, got %.0f", c.seconds)
	}
	start, seconds, ok := referenceWindow(50, 15, seedance2MaxReference, nil, "video/mp4")
	if !ok || start != 50 || seconds != 15 {
		t.Fatalf("window = %v %v %v", start, seconds, ok)
	}
	if _, seconds, _ := referenceWindow(0, 30, seedance2MaxReference, nil, ""); seconds != 15 {
		t.Fatalf("Seedance 2.0 takes 15 seconds of reference, got %.0f", seconds)
	}
}

func TestAReferenceThatCannotBeCutFailsTheClipSoItIsRefunded(t *testing.T) {
	c := &cutter{err: errors.New("broken file")}
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: withReference{voiced{10}}, Uploader: namedUploads{}, Reference: c.cut}
	_, err := b.Build(context.Background(), referencedJob(EngineSeedance2, 8, 0))
	var user *transform.UserError
	if !errors.As(err, &user) || !strings.Contains(user.Message, "reference video could not be used") {
		t.Fatalf("a clip charged for its reference must not be made without it: %v", err)
	}
	b.Reference = nil
	if _, err := b.Build(context.Background(), referencedJob(EngineSeedance2, 8, 0)); !errors.As(err, &user) {
		t.Fatalf("without ffmpeg the reference cannot be used: %v", err)
	}
}

func TestAReferenceCostsDoubleOnlyWhenTheModelIsShownIt(t *testing.T) {
	req := Request{Scenes: []Scene{{Prompt: "x", Seconds: 10}}, PersonMediaID: adaPhoto, ReferenceMediaID: ladyTour, Engine: EngineSeedance2}
	if req.BilledSeconds() != 20 {
		t.Fatalf("Seedance with a reference bills %d seconds, not 20", req.BilledSeconds())
	}
	kling := req
	kling.Engine = EngineKling3
	if kling.BilledSeconds() != 10 {
		t.Fatalf("Kling never sees the reference, so it bills %d, not 10", kling.BilledSeconds())
	}
	nobody := req
	nobody.PersonMediaID = ""
	if nobody.BilledSeconds() != 10 {
		t.Fatalf("without a picked person the reference is not used, billed %d", nobody.BilledSeconds())
	}
	if got := referenced(t, EngineKling3, 8, 0, &cutter{}); got.Input["reference_video_urls"] != nil {
		t.Fatal("Kling was sent a reference it is not charged for")
	}
}

func TestAReferenceSurvivesTheJobAndIsChecked(t *testing.T) {
	back, err := ParseArgs(referencedJob(EngineSeedance2, 8, 12.5).Input)
	if err != nil || back.ReferenceMediaID != ladyTour || back.ReferenceStart != 12.5 {
		t.Fatalf("round trip = %+v %v", back, err)
	}
	bad := referencedJob(EngineSeedance2, 8, 0).Input
	bad["reference_media_id"] = "not-an-id"
	if _, err := ParseArgs(bad); !errors.Is(err, ErrInvalid) {
		t.Fatal("a reference that is not a media id was accepted")
	}
	late := referencedJob(EngineSeedance2, 8, 0).Input
	late["reference_start"] = float64(MaxReferenceStart + 1)
	if _, err := ParseArgs(late); !errors.Is(err, ErrInvalid) {
		t.Fatal("a reference start past ten minutes was accepted")
	}
}
