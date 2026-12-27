package ffmpeg

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/moves"
)

// makeClip renders a short test clip with ffmpeg itself.
func makeClip(t *testing.T, r Runner, name string, withSound bool) []byte {
	t.Helper()
	out := filepath.Join(t.TempDir(), name)
	args := []string{"-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=25:duration=3"}
	if withSound {
		args = append(args, "-f", "lavfi", "-i", "sine=frequency=440:duration=3", "-c:a", "aac")
	}
	args = append(args, "-c:v", "libx264", "-pix_fmt", "yuv420p", out)
	if b, err := exec.Command(r.Path, args...).CombinedOutput(); err != nil {
		t.Skipf("cannot render a test clip: %v %s", err, b)
	}
	data, err := os.ReadFile(out)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

// streams lists the kinds of stream in a file, using ffprobe beside ffmpeg.
func streams(t *testing.T, r Runner, data []byte) string {
	t.Helper()
	probe := filepath.Join(filepath.Dir(r.Path), "ffprobe")
	if _, err := os.Stat(probe); err != nil {
		t.Skip("ffprobe not installed")
	}
	f := filepath.Join(t.TempDir(), "x.mp4")
	if err := os.WriteFile(f, data, 0o600); err != nil {
		t.Fatal(err)
	}
	b, err := exec.Command(probe, "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", f).Output()
	if err != nil {
		t.Fatal(err)
	}
	return strings.Join(strings.Fields(string(b)), ",")
}

func TestWithSoundPutsTheOriginalSoundUnderTheEditedPicture(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	edited := makeClip(t, r, "edited.mp4", false)
	original := makeClip(t, r, "original.mp4", true)

	out, err := r.WithSound(context.Background(), edited, original)
	if err != nil {
		t.Fatal(err)
	}
	if got := streams(t, r, out); got != "video,audio" {
		t.Fatalf("streams = %q, want video,audio", got)
	}
}

func TestWithSoundKeepsASilentVideoWhenTheOriginalHasNoSound(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	edited := makeClip(t, r, "edited.mp4", false)
	original := makeClip(t, r, "original.mp4", false)

	out, err := r.WithSound(context.Background(), edited, original)
	if err != nil {
		t.Fatal(err)
	}
	if got := streams(t, r, out); got != "video" {
		t.Fatalf("streams = %q, want video", got)
	}
}

func TestWithSoundRefusesGarbage(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	if _, err := r.WithSound(context.Background(), []byte("not a video"), []byte("nor this")); err == nil {
		t.Fatal("garbage was accepted")
	}
}

func TestMissingFfmpegIsReported(t *testing.T) {
	if _, err := (Runner{}).WithSound(context.Background(), nil, nil); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("err = %v, want ErrUnavailable", err)
	}
}

// meanVolume reads how loud a sound file is, in dB, from ffmpeg itself.
func meanVolume(t *testing.T, r Runner, data []byte) float64 {
	t.Helper()
	f := filepath.Join(t.TempDir(), "x.bin")
	if err := os.WriteFile(f, data, 0o600); err != nil {
		t.Fatal(err)
	}
	b, _ := exec.Command(r.Path, "-hide_banner", "-nostdin", "-i", f, "-af", "volumedetect", "-f", "null", "-").CombinedOutput()
	_, after, ok := strings.Cut(string(b), "mean_volume: ")
	if !ok {
		t.Fatalf("no volume read: %s", b)
	}
	var db float64
	if _, err := fmt.Sscanf(after, "%f", &db); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestAQuietVoiceIsBroughtUpToSpeechLevel(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	quiet := filepath.Join(t.TempDir(), "quiet.m4a")
	if b, err := exec.Command(r.Path, "-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=220:duration=6", "-af", "volume=-40dB", "-c:a", "aac", quiet).CombinedOutput(); err != nil {
		t.Skipf("cannot render a test voice: %v %s", err, b)
	}
	data, err := os.ReadFile(quiet)
	if err != nil {
		t.Fatal(err)
	}
	before := meanVolume(t, r, data)
	leveled, err := r.Leveled(context.Background(), data, 0)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.HasPrefix(leveled, []byte("RIFF")) || !bytes.Equal(leveled[8:12], []byte("WAVE")) {
		t.Fatalf("a leveled voice must be a WAV file, the video model refuses AAC; it starts %q", leveled[:12])
	}
	after := meanVolume(t, r, leveled)
	if before > -40 {
		t.Fatalf("the test voice should start quiet, it is %.1f dB", before)
	}
	if after < -24 || after > -12 {
		t.Fatalf("a quiet voice (%.1f dB) is brought to speech level, got %.1f dB", before, after)
	}
}

func TestLevelingWithoutFfmpegSaysSo(t *testing.T) {
	if _, err := (Runner{}).Leveled(context.Background(), []byte("x"), 0); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("want ErrUnavailable, got %v", err)
	}
}

func probeVideo(t *testing.T, r Runner, data []byte) (width, height int, fps string, seconds float64) {
	t.Helper()
	probe := filepath.Join(filepath.Dir(r.Path), "ffprobe")
	if _, err := os.Stat(probe); err != nil {
		t.Skip("ffprobe not installed")
	}
	f := filepath.Join(t.TempDir(), "p.mp4")
	if err := os.WriteFile(f, data, 0o600); err != nil {
		t.Fatal(err)
	}
	b, err := exec.Command(probe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate:format=duration", "-of", "default=nw=1:nk=1", f).Output()
	if err != nil {
		t.Fatal(err)
	}
	fields := strings.Fields(string(b))
	if len(fields) < 4 {
		t.Fatalf("probe = %q", b)
	}
	fmt.Sscan(fields[0], &width)
	fmt.Sscan(fields[1], &height)
	fmt.Sscan(fields[3], &seconds)
	return width, height, fields[2], seconds
}

// waving is a figure on the left with one arm going up and down. Nobody is
// seen in the last two of its four seconds.
func waving() moves.Track {
	track := moves.Track{Width: 1080, Height: 1920, FPS: 12}
	for i := range 48 {
		if i >= 24 {
			track.Frames = append(track.Frames, nil)
			continue
		}
		frame := make([]int, 2*moves.Points)
		for p := range frame {
			frame[p] = -1
		}
		for p, at := range map[int][2]int{0: {300, 200}, 3: {250, 300}, 4: {350, 300}, 5: {220, 420}, 7: {200, 520 - 10*(i%12)}, 9: {260, 600}, 10: {340, 600}} {
			frame[2*p], frame[2*p+1] = at[0], at[1]
		}
		track.Frames = append(track.Frames, frame)
	}
	return track
}

func TestAReferencePieceIsAShortSilentStickFigureOnBlack(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	figure, err := r.MovesVideo(t.Context(), waving())
	if err != nil {
		t.Fatal(err)
	}
	if _, _, _, seconds := probeVideo(t, r, figure); seconds < 3.9 || seconds > 4.1 {
		t.Fatalf("the figure moves for %.2fs, the person did for 4", seconds)
	}
	out, err := r.ReferencePiece(t.Context(), figure, 0, 2)
	if err != nil {
		t.Fatal(err)
	}
	if got := streams(t, r, out); got != "video" {
		t.Fatalf("a movement reference has no sound: %s", got)
	}
	width, height, fps, seconds := probeVideo(t, r, out)
	if area := width * height; area < 409600 || area > 927408 || width%16 != 0 || height%16 != 0 || fps != "24/1" || seconds < 1.9 || seconds > 2.1 {
		t.Fatalf("%dx%d at %s for %.2fs is not what the video model takes", width, height, fps, seconds)
	}
	f := filepath.Join(t.TempDir(), "piece.mp4")
	if err := os.WriteFile(f, out, 0o600); err != nil {
		t.Fatal(err)
	}
	pixels, err := exec.Command(r.Path, "-nostdin", "-loglevel", "error", "-i", f, "-frames:v", "1", "-pix_fmt", "gray", "-f", "rawvideo", "-").Output()
	if err != nil {
		t.Fatal(err)
	}
	drawn := 0
	for i, p := range pixels {
		if p > 40 {
			drawn++
			if i%width > width/2 {
				t.Fatal("something is drawn where nobody stood")
			}
		}
	}
	if share := float64(drawn) / float64(len(pixels)); share < 0.005 || share > 0.1 {
		t.Fatalf("%.1f%% of the picture is drawn", share*100)
	}
}

func TestAPieceWithNobodyInItIsNeverSent(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	figure, err := r.MovesVideo(t.Context(), waving())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := r.ReferencePiece(t.Context(), figure, 1.8, 2); !errors.Is(err, ErrStill) {
		t.Fatalf("a black piece was cut: %v", err)
	}
}

func TestOnePieceIsCutAtATimeAndAStoppedJobDoesNotWaitItsTurn(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	cutting <- struct{}{}
	defer func() { <-cutting }()
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	if _, err := r.ReferencePiece(ctx, []byte("video"), 0, 2); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("a second piece did not wait for the first: %v", err)
	}
}

func TestTheSoundOfAClipComesOutAloneAndGoesBackAsItsOnlySound(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	clip := makeClip(t, r, "clip.mp4", true)
	sound, err := r.SoundOf(context.Background(), clip)
	if err != nil {
		t.Fatal(err)
	}
	if got := streams(t, r, sound); got != "audio" {
		t.Fatalf("the sound alone has streams %q", got)
	}
	swapped, err := r.WithSound(context.Background(), clip, sound)
	if err != nil {
		t.Fatal(err)
	}
	if got := streams(t, r, swapped); got != "video,audio" {
		t.Fatalf("the old sound must be dropped, not kept beside the new one: %q", got)
	}
	if _, err := (Runner{}).SoundOf(context.Background(), clip); err != ErrUnavailable {
		t.Fatalf("without ffmpeg it says so: %v", err)
	}
}
