package generate

import (
	"context"
	"encoding/binary"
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
