// Package ffmpeg runs the ffmpeg program for the few jobs a provider cannot do,
// such as putting a person's own sound back on a video the provider returned
// silent. Every file goes through a private temporary folder that is removed
// afterwards, and ffmpeg is never handed anything but those files.
package ffmpeg

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/moves"
)

// ErrUnavailable means ffmpeg is not installed where the server runs.
var ErrUnavailable = errors.New("ffmpeg is not available")

// Timeout bounds one run. Copying a short video's picture and re-encoding its
// sound takes seconds; anything slower is stuck.
const Timeout = 2 * time.Minute

// Runner finds and runs ffmpeg.
type Runner struct {
	// Path is the ffmpeg program. Empty means it is not installed.
	Path string
}

// Find looks for ffmpeg: the FFMPEG_PATH setting first, then the PATH.
// A Runner with an empty Path is returned when there is none.
func Find() Runner {
	if p := strings.TrimSpace(os.Getenv("FFMPEG_PATH")); p != "" {
		if _, err := os.Stat(p); err == nil {
			return Runner{Path: p}
		}
		return Runner{}
	}
	if p, err := exec.LookPath("ffmpeg"); err == nil {
		return Runner{Path: p}
	}
	return Runner{}
}

// Available says whether ffmpeg can be run.
func (r Runner) Available() bool { return r.Path != "" }

// WithSound returns the picture of video with the sound of source laid under
// it. The picture is copied untouched; the sound is encoded as AAC so any phone
// recording fits an MP4. The result is cut to the shorter of the two. When
// source has no sound, the video is returned as an MP4 without it.
func (r Runner) WithSound(ctx context.Context, video, source []byte) ([]byte, error) {
	if !r.Available() {
		return nil, ErrUnavailable
	}
	dir, err := os.MkdirTemp("", "bs-mux-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)

	in, src, out := filepath.Join(dir, "video.mp4"), filepath.Join(dir, "source.mov"), filepath.Join(dir, "out.mp4")
	if err := os.WriteFile(in, video, 0o600); err != nil {
		return nil, err
	}
	if err := os.WriteFile(src, source, 0o600); err != nil {
		return nil, err
	}
	err = r.run(ctx,
		"-i", in, "-i", src,
		"-map", "0:v:0", "-map", "1:a:0?",
		"-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
		"-shortest", "-movflags", "+faststart",
		out,
	)
	if err != nil {
		return nil, err
	}
	return os.ReadFile(out)
}

// SoundOf returns the sound of a video on its own, as a mono WAV file.
func (r Runner) SoundOf(ctx context.Context, video []byte) ([]byte, error) {
	if !r.Available() {
		return nil, ErrUnavailable
	}
	dir, err := os.MkdirTemp("", "bs-sound-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)
	in, out := filepath.Join(dir, "video.mp4"), filepath.Join(dir, "sound.wav")
	if err := os.WriteFile(in, video, 0o600); err != nil {
		return nil, err
	}
	if err := r.run(ctx, "-i", in, "-vn", "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", out); err != nil {
		return nil, err
	}
	return os.ReadFile(out)
}

// VoiceLevel is how loud a voice sample is made before a model copies it:
// speech loudness in LUFS. A phone held far away records far quieter than this,
// and a model copying a quiet sample copies a weak, noisy voice.
const VoiceLevel = "-18"

// Leveled returns a voice recording at one steady speech loudness, with the
// low rumble under a voice removed, as a WAV file. Quiet recordings come up
// and loud ones come down. A recording is cut after longest seconds; 0 keeps
// all of it.
func (r Runner) Leveled(ctx context.Context, sound []byte, longest float64) ([]byte, error) {
	if !r.Available() {
		return nil, ErrUnavailable
	}
	dir, err := os.MkdirTemp("", "bs-voice-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)

	in, out := filepath.Join(dir, "voice.in"), filepath.Join(dir, "voice.wav")
	if err := os.WriteFile(in, sound, 0o600); err != nil {
		return nil, err
	}
	args := []string{"-i", in, "-vn"}
	if longest > 0 {
		args = append(args, "-t", strconv.FormatFloat(longest, 'f', 2, 64))
	}
	err = r.run(ctx, append(args,
		"-af", "highpass=f=70,loudnorm=I="+VoiceLevel+":TP=-2:LRA=11",
		"-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le",
		out,
	)...)
	if err != nil {
		return nil, err
	}
	return os.ReadFile(out)
}

// cutting lets one piece be cut at a time. The server has 512 MB for everything,
// and one long video starts several clips at once.
var cutting = make(chan struct{}, 1)

// ErrStill is a piece in which nobody is seen for most of it.
var ErrStill = errors.New("ffmpeg: nobody moves in this piece")

func (r Runner) turn(ctx context.Context) (done func(), err error) {
	select {
	case cutting <- struct{}{}:
		return func() { <-cutting }, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// MovesVideo draws a person's movement as a silent stick figure on black.
func (r Runner) MovesVideo(ctx context.Context, track moves.Track) ([]byte, error) {
	if !r.Available() {
		return nil, ErrUnavailable
	}
	done, err := r.turn(ctx)
	if err != nil {
		return nil, err
	}
	defer done()
	dir, err := os.MkdirTemp("", "bs-moves-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)

	ctx, cancel := context.WithTimeout(ctx, Timeout)
	defer cancel()
	frames, drawn := io.Pipe()
	go func() { drawn.CloseWithError(track.Draw(ctx, drawn)) }()
	defer frames.Close()

	width, height := track.Size()
	out := filepath.Join(dir, "moves.mp4")
	err = r.runFrom(ctx, frames,
		"-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", fmt.Sprintf("%dx%d", width, height), "-r", strconv.Itoa(moves.FPS), "-i", "pipe:0",
		"-an",
		"-c:v", "libx264", "-threads", "1", "-preset", "ultrafast", "-crf", "20", "-g", strconv.Itoa(moves.FPS), "-movflags", "+faststart",
		out,
	)
	if err != nil {
		return nil, err
	}
	return os.ReadFile(out)
}

// ReferencePiece cuts seconds of a stick figure from start, silent, as an MP4 a
// video model can follow the movement of. A piece with nobody in it for most of
// its length is ErrStill: it would teach the model nothing but black.
func (r Runner) ReferencePiece(ctx context.Context, video []byte, start, seconds float64) ([]byte, error) {
	if !r.Available() {
		return nil, ErrUnavailable
	}
	if start < 0 || seconds <= 0 {
		return nil, errors.New("ffmpeg: a piece needs a start and a length")
	}
	done, err := r.turn(ctx)
	if err != nil {
		return nil, err
	}
	defer done()
	dir, err := os.MkdirTemp("", "bs-ref-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)

	in, out, glance := filepath.Join(dir, "ref.in"), filepath.Join(dir, "ref.mp4"), filepath.Join(dir, "glance")
	if err := os.WriteFile(in, video, 0o600); err != nil {
		return nil, err
	}
	err = r.run(ctx,
		"-threads", "1", "-filter_threads", "1",
		"-ss", strconv.FormatFloat(start, 'f', 2, 64), "-i", in,
		"-t", strconv.FormatFloat(seconds, 'f', 2, 64),
		"-an", "-sn", "-dn", "-map_metadata", "-1",
		"-c:v", "libx264", "-threads", "1", "-preset", "ultrafast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
		out,
	)
	if err != nil {
		return nil, err
	}
	err = r.run(ctx, "-threads", "1", "-i", out, "-vf", fmt.Sprintf("fps=4,scale=%d:%d:flags=area", glanceSide, glanceSide), "-pix_fmt", "gray", "-f", "rawvideo", glance)
	if err != nil {
		return nil, err
	}
	seen, err := os.ReadFile(glance)
	if err != nil {
		return nil, err
	}
	if !mostlyDrawn(seen) {
		return nil, ErrStill
	}
	return os.ReadFile(out)
}

const (
	glanceSide = 24
	// lit is brighter than video black, which is stored as 0 to a few.
	lit = 24
)

// mostlyDrawn says whether a figure is on at least six frames in ten.
func mostlyDrawn(glance []byte) bool {
	const size = glanceSide * glanceSide
	total, drawn := 0, 0
	for ; len(glance) >= size; glance = glance[size:] {
		total++
		if slices.Max(glance[:size]) > lit {
			drawn++
		}
	}
	return total > 0 && drawn*10 >= total*6
}

// run calls ffmpeg with fixed safe options in front: no prompts, no network
// protocols, a small thread budget for a small server.
func (r Runner) run(ctx context.Context, args ...string) error {
	return r.runFrom(ctx, nil, args...)
}

// runFrom is run with something for ffmpeg to read on its pipe.
func (r Runner) runFrom(ctx context.Context, input io.Reader, args ...string) error {
	ctx, cancel := context.WithTimeout(ctx, Timeout)
	defer cancel()
	base := []string{"-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-threads", "2", "-protocol_whitelist", "file,pipe"}
	cmd := exec.CommandContext(ctx, r.Path, append(base, args...)...)
	cmd.Stdin = input
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		msg := strings.TrimSpace(stderr.String())
		if len(msg) > 500 {
			msg = msg[:500]
		}
		return fmt.Errorf("ffmpeg: %w: %s", err, msg)
	}
	return nil
}
