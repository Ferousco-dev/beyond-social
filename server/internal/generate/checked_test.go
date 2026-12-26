package generate

import (
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

func checkedJob(engine, onScreen, image, shows string) jobs.Job {
	return jobs.Job{ID: "j1", UserID: "u1", Input: Request{
		Scenes: []Scene{{Prompt: shows + "\nSays: This is the living room.", Seconds: 8}}, Look: "A bright home",
		Sound: true, Engine: engine, PersonMediaID: adaPhoto, VoiceMediaID: adaVoice, ImageMediaID: image, OnScreen: onScreen,
	}.Args()}
}

func TestACheckedRoomIsMadeFromItsRealPhotoWithThePersonHeardAndNotSeen(t *testing.T) {
	d := &castDirector{castOut: "Rewritten."}
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}, Director: d}
	job := checkedJob(EngineSeedance2, OnScreenPlace, livingRoom, "The camera glides to the window.")
	got := buildWhenReady(t, b, job)
	shown, _ := got.Input["reference_image_urls"].([]string)
	if len(shown) != 1 || !strings.Contains(shown[0], livingRoom) {
		t.Fatalf("only the room is sent, so it is not redrawn around a person: %v", shown)
	}
	if voices, _ := got.Input["reference_audio_urls"].([]string); len(voices) != 1 {
		t.Fatalf("the words are still in the person's own voice: %v", voices)
	}
	prompt, _ := got.Input["prompt"].(string)
	for _, want := range []string{"Image 1 is real", "The camera glides to the window.", "never seen", "This is the living room."} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("missing %q: %s", want, prompt)
		}
	}
	if req, err := ParseArgs(job.Input); err != nil || req.Speaks() {
		t.Fatalf("nobody is seen talking, so the clip must not be failed for its lips: %v", err)
	}
	if b.PersonPhoto(t.Context(), job) != "" {
		t.Fatal("a room has no face to check, so it must not fail for lacking one")
	}
}

func TestACheckedClipIsSentAsItWasReadWithNoAddedLight(t *testing.T) {
	d := &castDirector{castOut: "Rewritten."}
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}, Director: d}
	for _, engine := range Engines {
		prompt, _ := buildWhenReady(t, b, checkedJob(engine, OnScreenPerson, adaPhoto, "She waves.")).Input["prompt"].(string)
		if !strings.Contains(prompt, "She waves.") || strings.Contains(prompt, "Rewritten") {
			t.Fatalf("%q: the shot the person read is the shot sent: %s", engine, prompt)
		}
		for _, light := range lights {
			if strings.Contains(prompt, light) {
				t.Fatalf("%q: a light that is not in the photo was named: %s", engine, prompt)
			}
		}
	}
}

func TestACheckedClipNeverDrawsAPictureOnAnyModel(t *testing.T) {
	for _, engine := range Engines {
		tasks := &heroTasks{}
		b := Builder{Hero: stillsOn(tasks, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
		buildWhenReady(t, b, checkedJob(engine, OnScreenPlace, livingRoom, "The camera glides."))
		buildWhenReady(t, b, checkedJob(engine, OnScreenPerson, adaPhoto, "She waves."))
		if n := tasks.created.Load(); n != 0 {
			t.Fatalf("%q: drew %d pictures instead of using the real ones", engine, n)
		}
	}
}

func TestWhatIsOnScreenMustMatchThePictures(t *testing.T) {
	for name, r := range map[string]Request{
		"unknown":               {OnScreen: "both", PersonMediaID: adaPhoto, ImageMediaID: livingRoom},
		"place without picture": {OnScreen: OnScreenPlace, PersonMediaID: adaPhoto},
		"place is the person":   {OnScreen: OnScreenPlace, PersonMediaID: adaPhoto, ImageMediaID: adaPhoto},
		"person without photo":  {OnScreen: OnScreenPerson, ImageMediaID: livingRoom},
	} {
		r.Scenes = []Scene{{Prompt: "A room", Seconds: 5}}
		if _, err := ParseArgs(r.Args()); err == nil {
			t.Fatalf("%s was accepted", name)
		}
	}
}

func TestAReferenceVideoIsNeverSentOrPaidForEvenByAJobThatNamesOne(t *testing.T) {
	for _, engine := range Engines {
		job := checkedJob(engine, OnScreenPlace, livingRoom, "A slow walk in from the door.")
		job.Input["reference_media_id"], job.Input["reference_start"] = "5b7d9f1a-3c5e-4a7b-9d1f-3a5c7e9b1d43", 4.0
		got := buildWhenReady(t, Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}, job)
		if _, sent := got.Input["reference_video_urls"]; sent {
			t.Fatalf("%s was sent the reference video: %v", engine, got.Input)
		}
	}
}

func TestACheckedRoomMovesTheCameraTheWayItsLineSays(t *testing.T) {
	got := buildWhenReady(t, Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}, checkedJob(EngineSeedance2, OnScreenPlace, livingRoom, "A quick walk in from the door."))
	prompt, _ := got.Input["prompt"].(string)
	if !strings.Contains(prompt, "A quick walk in from the door.") || strings.Contains(prompt, "slow, steady") {
		t.Fatalf("the line's own camera move is the only one asked for: %s", prompt)
	}
}

func TestACheckedPersonIsFilmedTheWayTheShotSaysAndNotTheWayTheirPhotoIsCropped(t *testing.T) {
	const shot = "Wide shot from the doorway, walking in behind them."
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
	prompt, _ := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPerson, adaPhoto, shot)).Input["prompt"].(string)
	if strings.Contains(strings.ToLower(prompt), "opens as in") {
		t.Fatalf("the photo must not decide how the clip opens: %s", prompt)
	}
	for _, want := range []string{shot, "never from the pose or crop of Image 1", `word for word: "This is the living room."`, "no subtitles"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("missing %q: %s", want, prompt)
		}
	}
}
