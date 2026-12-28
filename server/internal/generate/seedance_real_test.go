package generate

import (
	"context"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

const (
	livingRoom = "7a1c3e5f-2b4d-4f6a-8c0e-1d3f5a7b9c21"
	kitchen    = "9c2e4a6b-3d5f-4a7c-9e1b-2f4a6c8e0d32"
)

// tourJob is an agent explaining their own home: their photo, their photos of
// two rooms and their recorded voice.
func tourJob(engine string) jobs.Job {
	return jobs.Job{ID: "j1", UserID: "u1", Input: Request{
		Scenes: []Scene{{Prompt: "She walks in from the hallway and points at the window\nSays: This is the living room.", Seconds: 8}},
		Sound:  true, Engine: engine, PersonMediaID: adaPhoto, VoiceMediaID: adaVoice, PlaceMediaIDs: []string{livingRoom, kitchen},
	}.Args()}
}

func realTour(t *testing.T, engine string, voiceSeconds int) transform.Prepared {
	t.Helper()
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{voiceSeconds}, Uploader: namedUploads{}}
	return buildWhenReady(t, b, tourJob(engine))
}

func TestSeedanceFilmsTheRealPersonInTheirRealRoomsInTheirOwnVoice(t *testing.T) {
	models := map[string]string{
		EngineSeedance: ModelSeedance, EngineSeedance2: ModelSeedance2, EngineSeedance2Fast: ModelSeedance2Fast, EngineSeedance2Mini: ModelSeedance2Mini,
	}
	for engine, model := range models {
		got := realTour(t, engine, 10)
		pictures, _ := got.Input["reference_image_urls"].([]string)
		if got.Model != model || len(pictures) != 3 || !strings.Contains(pictures[0], adaPhoto) || !strings.Contains(pictures[1], livingRoom) || !strings.Contains(pictures[2], kitchen) {
			t.Fatalf("%s is sent the person first, then each room, as they are: model %s pictures %v", engine, got.Model, pictures)
		}
		voices, _ := got.Input["reference_audio_urls"].([]string)
		if len(voices) != 1 || !strings.Contains(voices[0], adaVoice) {
			t.Fatalf("%s is sent the person's own voice: %v", engine, voices)
		}
		if _, opens := got.Input["first_frame_url"]; opens {
			t.Fatalf("%s cannot open on a picture and follow references in one request", engine)
		}
		if got.Input["resolution"] != "720p" || got.Input["generate_audio"] != true || got.Input["duration"] != 8 {
			t.Fatalf("%s is asked for 8 seconds at 720p with sound: %+v", engine, got.Input)
		}
		prompt, _ := got.Input["prompt"].(string)
		if !strings.Contains(prompt, "Use the person in @Image 1") || !strings.Contains(prompt, "Use the place in @Image 2 to @Image 3") || !strings.Contains(prompt, "This is the living room.") {
			t.Fatalf("%s is told what each picture is and the exact words said: %q", engine, prompt)
		}
	}
}

func TestOnlySeedance25IsToldHowItsPicturesAreUsed(t *testing.T) {
	if got := realTour(t, EngineSeedance, 10); got.Input["omni_reference_task_type"] != "reference" {
		t.Fatalf("Seedance 2.5 is told its pictures are references: %+v", got.Input)
	}
	if _, sent := realTour(t, EngineSeedance2, 10).Input["omni_reference_task_type"]; sent {
		t.Fatal("Seedance 2.0 has no such field and must not be sent it")
	}
}

func TestAVoiceTooLongForTheModelIsLeftOutAndTheClipIsStillMade(t *testing.T) {
	if _, sent := realTour(t, EngineSeedance2, 20).Input["reference_audio_urls"]; sent {
		t.Fatal("Seedance 2.0 takes a voice of up to 15 seconds; a 20 second one was sent")
	}
	if _, sent := realTour(t, EngineSeedance, 20).Input["reference_audio_urls"]; !sent {
		t.Fatal("Seedance 2.5 takes a voice of up to 30 seconds; a 20 second one was left out")
	}
	if _, sent := realTour(t, EngineSeedance, 1).Input["reference_audio_urls"]; sent {
		t.Fatal("a 1 second recording is too short to follow")
	}
}

func TestPlacePhotosAreBoundedAndSurviveTheJob(t *testing.T) {
	r := Request{Scenes: []Scene{{Prompt: "A room", Seconds: 5}}, PersonMediaID: adaPhoto, PlaceMediaIDs: []string{livingRoom, kitchen}}
	back, err := ParseArgs(r.Args())
	if err != nil || len(back.PlaceMediaIDs) != 2 || back.PlaceMediaIDs[1] != kitchen {
		t.Fatalf("the place photos are kept through the job: %+v %v", back.PlaceMediaIDs, err)
	}
	for range MaxPlacePhotos {
		r.PlaceMediaIDs = append(r.PlaceMediaIDs, livingRoom)
	}
	if err := r.Validate(); err == nil {
		t.Fatalf("%d place photos were accepted; the model takes %d with the person", len(r.PlaceMediaIDs), MaxPlacePhotos+1)
	}
	r.PlaceMediaIDs = []string{"not-an-id"}
	if err := r.Validate(); err == nil {
		t.Fatal("a place photo that is not a media id was accepted")
	}
}

func TestAProductOrPlaceTheClipShowsIsFollowedAsItIsToo(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: pictures{}, Uploader: namedUploads{}}
	got := buildWhenReady(t, b, personJob(EngineSeedance2, soapPhoto, twoShots...))
	shown, _ := got.Input["reference_image_urls"].([]string)
	if len(shown) != 2 || !strings.Contains(shown[0], adaPhoto) || !strings.Contains(shown[1], soapPhoto) {
		t.Fatalf("the person and the real product are both followed, with nothing drawn in between: %v", shown)
	}
}

func TestEveryPartOfARealTourIsFramedTheSame(t *testing.T) {
	for _, engine := range []string{EngineSeedance, EngineSeedance2, EngineSeedance2Fast, EngineSeedance2Mini} {
		prompt, _ := realTour(t, engine, 8).Input["prompt"].(string)
		if !strings.Contains(prompt, sameFraming) {
			t.Fatalf("%s: every part holds one camera distance so joins do not jump: %q", engine, prompt)
		}
	}
}

func TestTheShotWriterNeverOverridesTheFramingOfARealTour(t *testing.T) {
	d := &castDirector{castOut: "She walks in and points at the window. Says: This is the living room."}
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}, Director: d}
	prompt, _ := buildWhenReady(t, b, tourJob(EngineSeedance2)).Input["prompt"].(string)
	if !strings.Contains(d.cast, sameFraming) {
		t.Fatalf("the shot writer is told the framing is fixed: %q", d.cast)
	}
	if !strings.Contains(castDirectorSystem, `"Framing:" line`) {
		t.Fatal("the shot writer's rules say a given framing is kept, not replaced by its own")
	}
	if strings.Contains(prompt, "Handheld") {
		t.Fatalf("a held distance is not also told to be handheld: %q", prompt)
	}
}

func TestADrawnCastStillPicksItsOwnFraming(t *testing.T) {
	d := &castDirector{castOut: "Close-up: Ada rinses the soap."}
	Builder{Director: d}.castShot(context.Background(), partBrief, 5, MaxShotRunes-personTagCost, "")
	if strings.Contains(d.cast, "Framing:") {
		t.Fatalf("only a real tour fixes the framing: %q", d.cast)
	}
}

func TestAPhotoSaysHowThePlaceLooksAndIsNeverTheOpeningFrame(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
	for _, shown := range []string{OnScreenPerson, OnScreenPlace} {
		input := buildWhenReady(t, b, checkedJob(EngineSeedance2, shown, livingRoom, "The camera moves past the sofa.")).Input
		prompt, _ := input["prompt"].(string)
		if _, opens := input["first_frame_url"]; opens {
			t.Fatalf("%s: a saved photo is sent as the opening picture", shown)
		}
		if !strings.Contains(prompt, "never the first frame of the clip") || strings.Contains(prompt, "is what the clip shows") {
			t.Fatalf("%s: the photo is still the frame the clip starts on: %q", shown, prompt)
		}
		if !strings.Contains(prompt, "with nothing added or removed") {
			t.Fatalf("%s: the place may be changed: %q", shown, prompt)
		}
	}
	person, _ := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She walks to the window.")).Input["prompt"].(string)
	if !strings.Contains(person, "not from where the photo was taken") {
		t.Fatalf("a person is filmed from where the photo was taken: %q", person)
	}
	room, _ := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPlace, livingRoom, "A slow push in.")).Input["prompt"].(string)
	if !strings.Contains(room, "not on the whole photo") || !strings.Contains(room, "stays inside what the picture already shows") {
		t.Fatalf("a room with nobody in it opens on its photo, or leaves what the photo shows: %q", room)
	}
}

func TestAPersonInARoomIsSentAsTheirFaceAndThatRoom(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
	job := checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She walks to the window.")
	input := buildWhenReady(t, b, job).Input
	pictures, _ := input["reference_image_urls"].([]string)
	prompt, _ := input["prompt"].(string)
	if len(pictures) != 2 || !strings.Contains(prompt, "inside the place in @Image 2") || strings.Contains(prompt, "nobody in view") {
		t.Fatalf("pictures %v prompt %q", pictures, prompt)
	}
	if got := checkedPicture(Request{OnScreen: OnScreenPerson, PersonMediaID: adaPhoto, ImageMediaID: livingRoom}); got != adaPhoto {
		t.Fatalf("a model that takes one picture opens on the person, never on an empty room with a stranger: %s", got)
	}
}

func TestAPersonsPhotoIsAGuideToWhoTheyAreAndNeverWhereTheClipStarts(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
	for name, picture := range map[string]string{"on their own photo": adaPhoto, "in a room": livingRoom} {
		input := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPerson, picture, "She waves.")).Input
		prompt, _ := input["prompt"].(string)
		if _, opens := input["first_frame_url"]; opens {
			t.Fatalf("%s: the person's photo is sent as the opening picture", name)
		}
		if !strings.Contains(prompt, "Image 1 is a guide to who they are, never the first frame of the clip") {
			t.Fatalf("%s: the photo may still be the frame the clip starts on: %q", name, prompt)
		}
		if strings.Contains(prompt, "stay in the place and the light of that image") {
			t.Fatalf("%s: the clip is told to stay inside the photo, which brings the selfie to life: %q", name, prompt)
		}
	}
	alone, _ := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPerson, adaPhoto, "She waves.")).Input["prompt"].(string)
	if !strings.Contains(alone, "not their photo brought to life") {
		t.Fatalf("a person with no room photo is still new footage: %q", alone)
	}
}

func TestTheClipPromptIsCleanAndAsksForTheSoundOfARealRoom(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
	prompt, _ := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She walks to the window.")).Input["prompt"].(string)
	for _, want := range []string{roomSound, "@Image 1", "@Image 2", "the timbre of @Audio 1", "{This is the living room.}", "chest up", "a slight smile that comes late"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("missing %q: %s", want, prompt)
		}
	}
	for _, gone := range []string{"no echo", `"This is the living room."`, "two metres", "never stand frozen"} {
		if strings.Contains(prompt, gone) {
			t.Fatalf("%q asks for a silent room, a far-off face or a stiff person: %s", gone, prompt)
		}
	}
	fixed := len(strings.Fields(prompt)) - len(strings.Fields("She walks to the window. This is the living room."))
	if fixed > 235 || strings.Count(prompt, "never") > 4 {
		t.Fatalf("the wording around the shot grew to %d words with %d never: a long list of rules makes stiff clips\n%s", fixed, strings.Count(prompt, "never"), prompt)
	}
	silent := checkedJob(EngineSeedance2, OnScreenPlace, livingRoom, "A slow push in.")
	silent.Input["sound"] = false
	if quiet, _ := buildWhenReady(t, b, silent).Input["prompt"].(string); strings.Contains(quiet, roomSound) {
		t.Fatalf("a clip made without sound is not asked for room sound: %s", quiet)
	}
}

func TestAPersonInARoomTakesOnlyTheirLooksFromTheirPhotoAndTheirLightFromTheRoom(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
	inRoom, _ := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She walks to the window.")).Input["prompt"].(string)
	for _, want := range []string{
		"Only their looks come from @Image 1; the place lights them.",
		"unretouched skin",
	} {
		if !strings.Contains(inRoom, want) {
			t.Fatalf("a face lit by its selfie looks pasted into the room; missing %q: %s", want, inRoom)
		}
	}
	if strings.Contains(inRoom, "the light of the picture") {
		t.Fatalf("with two pictures, \"the picture\" does not say whose light to use: %s", inRoom)
	}
	alone, _ := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPerson, adaPhoto, "She waves.")).Input["prompt"].(string)
	if strings.Contains(alone, "@Image 2") || strings.Contains(alone, "the place lights them") {
		t.Fatalf("a person with no room photo has only their own photo to take the place from: %s", alone)
	}
}

func TestAClipFilmedBySomeoneElseStaysWideWhileThePersonSpeaks(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
	job := checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She walks to the window.")
	job.Input["filmed_by"] = FilmedByOther
	prompt, _ := buildWhenReady(t, b, job).Input["prompt"].(string)
	for _, want := range []string{"Someone else holds the phone", "one continuous take with no cut", "whole body", "They say to the person filming, in English only, word for word: {This is the living room.}"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("missing %q: %s", want, prompt)
		}
	}
	for _, close := range []string{"chest up", "face to the camera", "They say to the camera"} {
		if strings.Contains(prompt, close) {
			t.Fatalf("%q pulls the camera in to a selfie when they speak: %s", close, prompt)
		}
	}
	fixed := len(strings.Fields(prompt)) - len(strings.Fields("She walks to the window. This is the living room."))
	if fixed > 235 || strings.Count(prompt, "never") > 4 {
		t.Fatalf("the wording grew to %d words with %d never: %s", fixed, strings.Count(prompt, "never"), prompt)
	}
	selfie, _ := buildWhenReady(t, b, checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She walks to the window.")).Input["prompt"].(string)
	if !strings.Contains(selfie, "chest up") || strings.Contains(selfie, "Someone else holds the phone") {
		t.Fatalf("a clip with no choice made is filmed as before: %s", selfie)
	}
	if _, err := ParseArgs(map[string]any{"scenes": []any{}, "filmed_by": "drone"}); err == nil {
		t.Fatal("an unknown way of filming is refused")
	}
	place := checkedJob(EngineSeedance2, OnScreenPlace, livingRoom, "A slow push in.")
	place.Input["filmed_by"] = FilmedByOther
	if _, err := ParseArgs(place.Input); err == nil {
		t.Fatal("a clip with nobody in view has nobody to film")
	}
}

func TestASelfieStaysInThePersonsOwnHandForTheWholeClip(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{10}, Uploader: namedUploads{}}
	job := checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She walks to the window.")
	job.Input["filmed_by"] = FilmedBySelf
	prompt, _ := buildWhenReady(t, b, job).Input["prompt"].(string)
	for _, want := range []string{"They hold the phone themselves", "one continuous take with no cut", "chest up", "They say to the camera, in English only, word for word: {This is the living room.}"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("missing %q: %s", want, prompt)
		}
	}
	if strings.Contains(prompt, "Someone else holds the phone") {
		t.Fatalf("two people hold the phone in one clip: %s", prompt)
	}
	fixed := len(strings.Fields(prompt)) - len(strings.Fields("She walks to the window. This is the living room."))
	if fixed > 235 || strings.Count(prompt, "never") > 4 {
		t.Fatalf("the wording grew to %d words with %d never: %s", fixed, strings.Count(prompt, "never"), prompt)
	}
}
