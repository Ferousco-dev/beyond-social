package generate

import (
	"context"
	"encoding/binary"
	"errors"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

const adaVoice = "3c5e7a91-0b2d-4e6f-8a1c-5d7e9f0b2c43"

// recording is a silent WAV file that plays for this many seconds.
func recording(seconds int) []byte {
	const rate = 8000
	size := uint32(seconds * rate)
	wav := []byte("RIFF")
	wav = binary.LittleEndian.AppendUint32(wav, 36+size)
	wav = append(wav, "WAVEfmt "...)
	wav = binary.LittleEndian.AppendUint32(wav, 16)
	wav = binary.LittleEndian.AppendUint16(wav, 1)
	wav = binary.LittleEndian.AppendUint16(wav, 1)
	wav = binary.LittleEndian.AppendUint32(wav, rate)
	wav = binary.LittleEndian.AppendUint32(wav, rate)
	wav = binary.LittleEndian.AppendUint16(wav, 1)
	wav = binary.LittleEndian.AppendUint16(wav, 8)
	wav = append(wav, "data"...)
	wav = binary.LittleEndian.AppendUint32(wav, size)
	return append(wav, make([]byte, size)...)
}

// voiced serves the person's photo, and their recording at the length given.
type voiced struct{ seconds int }

func (v voiced) Load(_ context.Context, _, id string, _ int64) ([]byte, string, error) {
	if id == adaVoice {
		return recording(v.seconds), "audio/wav", nil
	}
	return []byte("jpg"), "image/jpeg", nil
}

func speakingJob(sound bool) jobs.Job {
	return jobs.Job{ID: "j1", UserID: "u1", Input: Request{
		Scenes: []Scene{{Prompt: "She looks up from her desk\nSays: Try this.", Seconds: 8}}, Sound: sound,
		ImageMediaID: adaPhoto, PersonMediaID: adaPhoto, VoiceMediaID: adaVoice, Look: "A bright kitchen in the morning",
	}.Args()}
}

func heardVoice(t *testing.T, seconds int, sound bool) []string {
	t.Helper()
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{seconds}, Uploader: namedUploads{}}
	prepared := buildWhenReady(t, b, speakingJob(sound))
	elements, _ := prepared.Input["kling_elements"].([]map[string]any)
	if len(elements) != 1 {
		t.Fatalf("the picked person is still kept: %+v", prepared.Input)
	}
	voices, _ := elements[0]["element_input_audio_urls"].([]string)
	return voices
}

func TestAPickedPersonsRecordingGoesWithTheirPhotoWhenTheySpeak(t *testing.T) {
	voices := heardVoice(t, 12, true)
	if len(voices) != 1 || voices[0] != "https://kie.example/up/"+adaVoice+".wav" {
		t.Fatalf("the person's own recording is sent with them: %+v", voices)
	}
}

func TestARecordingTheModelCannotTakeIsLeftOutAndTheClipIsStillMade(t *testing.T) {
	for _, seconds := range []int{4, 31} {
		if voices := heardVoice(t, seconds, true); voices != nil {
			t.Fatalf("a %d second recording was sent; the model takes 5 to 30 seconds: %+v", seconds, voices)
		}
	}
	for _, seconds := range []int{5, 30} {
		if voices := heardVoice(t, seconds, true); len(voices) != 1 {
			t.Fatalf("a %d second recording was left out", seconds)
		}
	}
	if voices := heardVoice(t, 12, false); voices != nil {
		t.Fatalf("a silent clip was sent a voice: %+v", voices)
	}
}

func TestAVoiceNeedsAPickedPerson(t *testing.T) {
	r := Request{Scenes: []Scene{{Prompt: "A desk", Seconds: 5}}, VoiceMediaID: adaVoice}
	if err := r.Validate(); err == nil {
		t.Fatal("a voice with no picked person was accepted")
	}
	r.VoiceMediaID, r.PersonMediaID = "not-an-id", adaPhoto
	if err := r.Validate(); err == nil {
		t.Fatal("a voice that is not a media id was accepted")
	}
}

// sentVoice records what a voice sample was when it was hosted for the model.
type sentVoice struct {
	mime string
	data []byte
}

func (s *sentVoice) Upload(_ context.Context, name, mime string, data []byte) (string, error) {
	if strings.HasPrefix(name, adaVoice) {
		s.mime, s.data = mime, data
	}
	return "https://kie.example/up/" + name, nil
}

func TestAVoiceIsLeveledBeforeTheModelCopiesIt(t *testing.T) {
	sent := &sentVoice{}
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{8}, Uploader: sent, Level: func(context.Context, []byte, float64) ([]byte, error) {
		return []byte("leveled"), nil
	}}
	buildWhenReady(t, b, speakingJob(true))
	if string(sent.data) != "leveled" || sent.mime != "audio/wav" {
		t.Fatalf("the model is sent the leveled voice, got %q as %s", sent.data, sent.mime)
	}
}

func TestAVoiceThatCannotBeLeveledIsSentAsSaved(t *testing.T) {
	sent := &sentVoice{}
	b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{8}, Uploader: sent, Level: func(context.Context, []byte, float64) ([]byte, error) {
		return nil, errors.New("no ffmpeg")
	}}
	buildWhenReady(t, b, speakingJob(true))
	if sent.mime != "audio/wav" || len(sent.data) == 0 {
		t.Fatalf("the saved voice is still sent, got %d bytes as %s", len(sent.data), sent.mime)
	}
}

func TestALongRecordingIsCutToWhatTheModelTakesNotDropped(t *testing.T) {
	for engine, most := range map[string]float64{EngineSeedance2: 15, EngineSeedance: 30} {
		var kept float64
		sent := &sentVoice{}
		b := Builder{Hero: stillsOn(&heroTasks{}, nil), Pictures: voiced{60}, Uploader: sent, Level: func(_ context.Context, _ []byte, longest float64) ([]byte, error) {
			kept = longest
			return []byte("cut"), nil
		}}
		got := buildWhenReady(t, b, tourJob(engine))
		voices, _ := got.Input["reference_audio_urls"].([]string)
		if len(voices) != 1 || string(sent.data) != "cut" || kept <= 0 || kept >= most {
			t.Fatalf("%s: a minute of voice is cut under %v seconds and sent, got %v seconds and %v", engine, most, kept, voices)
		}
	}
}

func TestOnlyAKindOfRecordingTheModelTakesIsSent(t *testing.T) {
	for mime, want := range map[string]bool{
		"audio/wav": true, "audio/x-wav": true, "audio/mpeg": true,
		"audio/mp4": false, "audio/aac": false, "audio/ogg": false, "audio/webm": false,
	} {
		if got := voiceTaken(mime); got != want {
			t.Errorf("%s: sent = %v, want %v", mime, got, want)
		}
	}
}
