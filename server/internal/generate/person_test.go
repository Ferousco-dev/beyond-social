package generate

import (
	"context"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

const (
	adaPhoto  = "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10"
	soapPhoto = "1b7d0c52-6a3e-4f0b-8d2c-9e4a7f3b5c21"
)

// namedUploads hosts each picture at an address that names it, so a test can
// tell the person's photo from a product's.
type namedUploads struct{}

func (namedUploads) Upload(_ context.Context, name, _ string, _ []byte) (string, error) {
	return "https://kie.example/up/" + name, nil
}

func personJob(engine, image string, scenes ...Scene) jobs.Job {
	return jobs.Job{ID: "j1", UserID: "u1", Input: Request{Scenes: scenes, Engine: engine, ImageMediaID: image, PersonMediaID: adaPhoto, Look: "A bright kitchen in the morning"}.Args()}
}

var twoShots = []Scene{{Prompt: "She lifts a bar of soap", Seconds: 4}, {Prompt: "She rinses it under the tap", Seconds: 6}}

func TestAPickedPersonIsKeptInEveryShotNotOnlyWhereTheClipOpens(t *testing.T) {
	tasks := &heroTasks{}
	b := Builder{Hero: stillsOn(tasks, nil), Pictures: pictures{}, Uploader: namedUploads{}}
	for range 3 {
		prepared := buildWhenReady(t, b, personJob(EngineKling3, adaPhoto, twoShots...))
		elements, _ := prepared.Input["kling_elements"].([]map[string]any)
		if len(elements) != 1 {
			t.Fatalf("a picked person is named as the person to keep: %+v", prepared.Input)
		}
		urls, _ := elements[0]["element_input_urls"].([]string)
		if len(urls) != 2 || urls[0] != "https://kie.example/up/"+adaPhoto+".jpg" || urls[1] != "https://kie.example/hero-1.jpg" {
			t.Fatalf("the person is their own photo and a scene drawn from it: %+v", urls)
		}
		for _, shot := range prepared.Input["multi_prompt"].([]map[string]any) {
			if !strings.HasSuffix(shot["prompt"].(string), " "+PersonTag) {
				t.Fatalf("every shot names the person, not only the first: %q", shot["prompt"])
			}
		}
	}
	if n := tasks.created.Load(); n != 1 {
		t.Fatalf("one scene is drawn for the whole video, drew %d", n)
	}
	refs, _ := tasks.input(0)["image_input"].([]string)
	if len(refs) != 1 || refs[0] != "https://kie.example/up/"+adaPhoto+".jpg" {
		t.Fatalf("the scene is drawn from the person's photo: %+v", tasks.input(0))
	}
}

func TestAPartThatShowsAProductStillShowsThePickedPerson(t *testing.T) {
	tasks := &heroTasks{}
	b := Builder{Hero: stillsOn(tasks, nil), Pictures: pictures{}, Uploader: namedUploads{}}
	prepared := buildWhenReady(t, b, personJob(EngineKling3, soapPhoto, twoShots...))
	if prepared.Input["kling_elements"] == nil {
		t.Fatalf("a part that shows a product still keeps the person: %+v", prepared.Input)
	}
	refs, _ := tasks.input(0)["image_input"].([]string)
	if len(refs) != 2 || refs[0] != "https://kie.example/up/"+adaPhoto+".jpg" || refs[1] != "https://kie.example/up/"+soapPhoto+".jpg" {
		t.Fatalf("the scene shows the person with the product: %+v", refs)
	}
	buildWhenReady(t, b, personJob(EngineKling3, adaPhoto, twoShots...))
	if n := tasks.created.Load(); n != 2 {
		t.Fatalf("the product part and the person part each have their own scene, drew %d", n)
	}
}

func TestAPickedPersonIsKeptOnEveryVideoModel(t *testing.T) {
	photo := "https://kie.example/up/" + adaPhoto + ".jpg"
	for _, engine := range []string{EngineKling4, EngineSeedance, EngineHappyWan} {
		b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: pictures{}, Uploader: namedUploads{}}
		prepared := buildWhenReady(t, b, personJob(engine, adaPhoto, twoShots...))
		urls, _ := prepared.Input["image_urls"].([]string)
		if engine != EngineKling4 {
			urls, _ = prepared.Input["reference_image_urls"].([]string)
		}
		if len(urls) != 2 || urls[0] != "https://kie.example/hero-1.jpg" || urls[1] != photo {
			t.Fatalf("%s: the scene and the person's photo are the references: %+v", engine, prepared.Input)
		}
		if prepared.Input["first_frame_url"] != nil {
			t.Fatalf("%s: the photo is a person to keep, not only an opening frame", engine)
		}
	}
}

func TestWithHiddenStillsOffAPickedPersonStillOpensTheClip(t *testing.T) {
	off := &HeroPhotos{Tasks: &heroTasks{}, Enabled: func(context.Context) bool { return false }}
	b := Builder{Hero: off, Pictures: pictures{}, Uploader: namedUploads{}}
	prepared, err := b.Build(context.Background(), personJob(EngineKling3, adaPhoto, twoShots...))
	if err != nil {
		t.Fatal(err)
	}
	urls, _ := prepared.Input["image_urls"].([]string)
	if len(urls) != 1 || urls[0] != "https://kie.example/up/"+adaPhoto+".jpg" || prepared.Input["kling_elements"] != nil {
		t.Fatalf("the clip opens on the photo as before: %+v", prepared.Input)
	}
}

func TestAPickedPersonsPhotoIsWhatTheFinishedClipIsCheckedAgainst(t *testing.T) {
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: pictures{}, Uploader: namedUploads{}}
	if got := b.PersonPhoto(context.Background(), personJob(EngineKling3, soapPhoto, twoShots...)); got != "https://kie.example/up/"+adaPhoto+".jpg" {
		t.Fatalf("the check compares the clip with the person's own photo, got %q", got)
	}
	plain := jobs.Job{ID: "j2", UserID: "u1", Input: Request{Scenes: twoShots, ImageMediaID: soapPhoto}.Args()}
	if got := b.PersonPhoto(context.Background(), plain); got != "" {
		t.Fatalf("a clip with no picked person has no face to check, got %q", got)
	}
}

func TestAPickedPersonMustBeARealPictureId(t *testing.T) {
	if _, err := ParseArgs(Request{Scenes: twoShots, PersonMediaID: "../someone-else"}.Args()); err == nil {
		t.Fatal("a person that is not a picture id was accepted")
	}
	got, err := ParseArgs(Request{Scenes: twoShots, PersonMediaID: adaPhoto}.Args())
	if err != nil || got.PersonMediaID != adaPhoto {
		t.Fatalf("the picked person is carried with the clip: %+v %v", got, err)
	}
}
