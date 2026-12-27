package transform

import (
	"context"
	"log/slog"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

// How far a clip's voice swap has got, kept in the job's result under "voice".
// A clip with no such key is not being swapped.
const (
	VoiceCloning = "cloning"
	VoiceDone    = "done"
	VoiceFailed  = "failed"

	voiceKey   = "voice"
	voiceAtKey = "voice_at"
)

// VoiceSwapper puts a person's own voice on a finished clip.
type VoiceSwapper interface {
	// Wanted says whether this clip will get the person's voice. It is cheap
	// and sends nothing.
	Wanted(ctx context.Context, job jobs.Job) bool
	// Swap replaces the voice and keeps the new clip in place of the first.
	Swap(ctx context.Context, job jobs.Job, url string) error
}

// swapTimeout covers cloning, saying the words again and putting the clip
// back together.
const swapTimeout = 4 * time.Minute

// swapSlots keeps the clips being swapped at once few: each is held in memory.
var swapSlots = make(chan struct{}, 2)

// swapVoice runs after the clip is its owner's, so nobody waits for it: the
// clip plays at once with the voice it was made with, and the person's own
// voice takes its place when it is ready. A swap that fails leaves the clip as
// it was made.
func (p *Processor) swapVoice(ctx context.Context, job jobs.Job, url string) {
	ctx = context.WithoutCancel(ctx)
	p.checking.Go(func() {
		swapSlots <- struct{}{}
		defer func() { <-swapSlots }()
		sctx, cancel := context.WithTimeout(ctx, swapTimeout)
		defer cancel()
		state := VoiceDone
		if err := p.Voice.Swap(sctx, job, url); err != nil {
			slog.Warn("a clip kept the voice it was made with", "job_id", job.ID, "error", err)
			state = VoiceFailed
		}
		if p.SaveVoice == nil {
			return
		}
		saveCtx, stop := context.WithTimeout(ctx, 5*time.Second)
		defer stop()
		if err := p.SaveVoice(saveCtx, job.ID, state); err != nil {
			slog.Error("save a clip's voice state", "job_id", job.ID, "error", err)
		}
	})
}
