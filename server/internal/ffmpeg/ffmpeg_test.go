package ffmpeg

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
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
	leveled, err := r.Leveled(context.Background(), data)
	if err != nil {
		t.Fatal(err)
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
	if _, err := (Runner{}).Leveled(context.Background(), []byte("x")); !errors.Is(err, ErrUnavailable) {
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

func TestAReferenceClipIsCutSilentAndSizedTheWaySeedanceTakesIt(t *testing.T) {
	r := Find()
	if !r.Available() {
		t.Skip("ffmpeg not installed")
	}
	out := filepath.Join(t.TempDir(), "tall.mp4")
	render := []string{"-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=1080x1920:rate=25:duration=6", "-f", "lavfi", "-i", "sine=frequency=440:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", out}
	if b, err := exec.Command(r.Path, render...).CombinedOutput(); err != nil {
		t.Skipf("cannot render a test clip: %v %s", err, b)
	}
	tall, err := os.ReadFile(out)
	if err != nil {
		t.Fatal(err)
	}
	clip, err := r.ReferenceClip(context.Background(), tall, 1, 3)
	if err != nil {
		t.Fatal(err)
	}
	if got := streams(t, r, clip); got != "video" {
		t.Fatalf("the reference keeps more than its picture: %s", got)
	}
	w, h, fps, seconds := probeVideo(t, r, clip)
	if pixels := w * h; pixels < 409600 || pixels > 927408 {
		t.Fatalf("%dx%d is outside the size Seedance takes", w, h)
	}
	if ratio := float64(w) / float64(h); ratio < 0.5 || ratio > 0.62 {
		t.Fatalf("the shape changed: %dx%d", w, h)
	}
	if fps != "30/1" {
		t.Fatalf("frame rate = %s", fps)
	}
	if seconds < 2.8 || seconds > 3.2 {
		t.Fatalf("cut to %.2f seconds, not 3", seconds)
	}
}
