package generate

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

const reference = "5b7d9f1a-3c5e-4a7b-9d1f-3a5c7e9b1d43"

type cutter struct {
	start, seconds float64
	cuts           int
	err            error
}

func (c *cutter) cut(_ context.Context, _ []byte, start, seconds float64) ([]byte, error) {
	c.start, c.seconds, c.cuts = start, seconds, c.cuts+1
	return []byte("piece"), c.err
}

func followingJob(engine, onScreen string, seconds int) jobs.Job {
	job := checkedJob(engine, onScreen, livingRoom, "Strolling in from the window.")
	job.Input["scenes"].([]any)[0].(map[string]any)["seconds"] = float64(seconds)
	job.Input["reference_media_id"], job.Input["reference_start"] = reference, 4.5
	return job
}

// The published 720p prices: 41 credits a second alone, 25 a second of input
// and output with a video, never less than the minimum for the clip's length.
func TestAPieceOfTheReferenceNeverAddsMoreThanATenthToTheCost(t *testing.T) {
	charged := map[int]int{4: 7, 5: 9, 6: 10, 7: 12, 8: 14, 9: 15, 10: 17, 11: 19, 12: 20, 13: 22, 14: 24, 15: 25}
	for clip, least := range charged {
		piece := ReferenceSeconds(clip)
		if piece < minReferencePiece || piece > maxReferencePiece {
			t.Fatalf("a %d second clip is sent %d seconds of the reference", clip, piece)
		}
		with, without := float64(25*max(least, clip+piece)), float64(41*clip)
		if with > without*referenceCost {
			t.Fatalf("a %d second clip goes from %.0f to %.0f credits", clip, without, with)
		}
	}
}

func TestOnlyAShortPieceIsSentAndOnlyWhereAPersonIsSeenMoving(t *testing.T) {
	for _, engine := range Engines {
		for _, onScreen := range []string{OnScreenPerson, OnScreenPlace} {
			c := &cutter{}
			b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}, Moves: voiced{10}.Load, Reference: c.cut}
			got := buildWhenReady(t, b, followingJob(engine, onScreen, 8))
			pieces, _ := got.Input["reference_video_urls"].([]string)
			prompt, _ := got.Input["prompt"].(string)
			want := onScreen == OnScreenPerson && (engine == EngineSeedance2 || engine == EngineSeedance2Fast || engine == EngineSeedance2Mini)
			if (len(pieces) == 1) != want || strings.Contains(prompt, "Video 1") != want {
				t.Fatalf("%q %s: sent %v with %s", engine, onScreen, pieces, prompt)
			}
			if want && (c.start != 4.5 || c.seconds != 5 || !strings.Contains(prompt, "Strolling in from the window.")) {
				t.Fatalf("%q: cut %.1fs from %.1f with %s", engine, c.seconds, c.start, prompt)
			}
		}
	}
}

func TestAReferenceThatCannotBeUsedNeverStopsTheClip(t *testing.T) {
	for name, b := range map[string]Builder{
		"no cutter": {},
		"cut fails": {Moves: voiced{10}.Load, Reference: (&cutter{err: errors.New("bad video")}).cut},
		"not a stick figure": {Reference: (&cutter{}).cut, Moves: func(context.Context, string, string, int64) ([]byte, string, error) {
			return nil, "", errors.New("that file is a real video")
		}},
		"clip of 3 s": {Moves: voiced{10}.Load, Reference: (&cutter{}).cut},
	} {
		b.Hero, b.Pictures, b.Uploader = stillsOn(&heroTasks{}, nil), voiced{10}, namedUploads{}
		seconds := 8
		if name == "clip of 3 s" {
			seconds = 3
		}
		got := buildWhenReady(t, b, followingJob(EngineSeedance2, OnScreenPerson, seconds))
		prompt, _ := got.Input["prompt"].(string)
		if _, sent := got.Input["reference_video_urls"]; sent || strings.Contains(prompt, "Video 1") {
			t.Fatalf("%s: %v", name, got.Input)
		}
	}
}

func TestThePreviewShowsThePieceThatIsSentWithoutCuttingIt(t *testing.T) {
	c := &cutter{}
	b := Builder{Pictures: voiced{10}, Uploader: namedUploads{}, Moves: voiced{10}.Load, Reference: c.cut}
	req, err := ParseArgs(followingJob(EngineSeedance2, OnScreenPerson, 4).Input)
	if err != nil {
		t.Fatal(err)
	}
	shown, err := previewService(EngineSeedance2).Preview(t.Context(), b, "u1", req)
	if err != nil {
		t.Fatal(err)
	}
	if c.cuts != 0 || shown.ReferenceMediaID != reference || shown.ReferenceStart != 4.5 || shown.ReferenceSeconds != 3 {
		t.Fatalf("shown %+v after %d cuts", shown, c.cuts)
	}
	sent := buildWhenReady(t, b, jobs.Job{ID: "j1", UserID: "u1", Input: req.Args()})
	if shown.Prompt != sent.Input["prompt"] || c.seconds != 3 {
		t.Fatalf("shown\n%s\nsent %.0fs\n%v", shown.Prompt, c.seconds, sent.Input["prompt"])
	}
}

func TestAReferenceMustBeAFileAndAStartInsideIt(t *testing.T) {
	for name, change := range map[string]func(map[string]any){
		"not a file": func(in map[string]any) { in["reference_media_id"] = "https://evil.example/v.mp4" },
		"before 0":   func(in map[string]any) { in["reference_start"] = -1.0 },
		"too late":   func(in map[string]any) { in["reference_start"] = 601.0 },
	} {
		job := followingJob(EngineSeedance2, OnScreenPerson, 8)
		change(job.Input)
		if _, err := ParseArgs(job.Input); err == nil {
			t.Fatalf("%s was accepted", name)
		}
	}
}
