package generate

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/mediatime"
	"github.com/google/uuid"
)

const (
	// MaxReferenceStart is the latest point in a reference a clip can follow.
	MaxReferenceStart = 600
	// The video model takes a reference of 2 seconds or more. A piece is kept
	// to 5: long enough for one gesture and a few steps.
	minReferencePiece = 2
	maxReferencePiece = 5
	maxReferenceBytes = 50 << 20
	// referenceCost is the most a clip with a piece costs next to the same clip
	// without one, from the published prices and minimum charges at 720p.
	referenceCost = 1.10
)

// referenceMoves says what the piece is for. It is a stick figure our own
// server drew, so no face, words or room can be copied out of it.
const referenceMoves = "@Video 1 shows only movement: a coloured stick figure on black that stands for the person here. Follow the actions of the stick figure in @Video 1 in the same order and at the same pace: how the body sways, turns and walks, how the head tilts, and how the arms, hands and fingers move. Take only the movement. No line, stick, dot or black background may appear in the new video, and the person keeps their own build, face and clothes from the pictures. The person's mouth follows only the words below."

func (r Request) checkReference() error {
	if r.ReferenceMediaID == "" {
		return nil
	}
	if _, err := uuid.Parse(r.ReferenceMediaID); err != nil {
		return fmt.Errorf("%w: unknown reference video", ErrInvalid)
	}
	if !(r.ReferenceStart >= 0 && r.ReferenceStart <= MaxReferenceStart) {
		return fmt.Errorf("%w: a reference starts at 0 to %d seconds", ErrInvalid, MaxReferenceStart)
	}
	return nil
}

// UsesReference says whether this clip follows a piece of the reference: only
// when a person is seen moving, on a model whose price for it stays small.
func (r Request) UsesReference() bool {
	return r.ReferenceMediaID != "" && r.OnScreen == OnScreenPerson && omniModels[r.Engine].reference && fits(r.Engine, r)
}

// CostFactor is what the clip costs us next to the plain price of its seconds.
func (r Request) CostFactor() float64 {
	if r.UsesReference() {
		return referenceCost
	}
	return 1
}

// ReferenceSeconds is how much of a reference a clip this long is sent. With a
// video in the request the model charges for at least five thirds of the
// clip's length, so a piece inside that room adds nothing more to the price.
func ReferenceSeconds(clipSeconds int) int {
	charged := (5*clipSeconds + 2) / 3
	return min(charged-clipSeconds, maxReferencePiece)
}

// referencePiece cuts and hosts this clip's piece of the reference. The
// movement is already written into the shot, so when the piece cannot be used
// the clip is made from the words alone instead of failing.
func (b Builder) referencePiece(ctx context.Context, job jobs.Job, req Request) string {
	if !req.UsesReference() || b.Reference == nil || b.Moves == nil {
		return ""
	}
	skip := func(why string, err error) string {
		slog.Warn("reference piece not used, the clip follows the words", "job_id", job.ID, "why", why, "error", err)
		return ""
	}
	data, mime, err := b.Moves(ctx, job.UserID, req.ReferenceMediaID, maxReferenceBytes)
	if err != nil {
		return skip("could not be read", err)
	}
	start, seconds := req.ReferenceStart, float64(ReferenceSeconds(req.TotalSeconds()))
	if total, known := mediatime.Seconds(data, mime); known {
		seconds = min(seconds, total)
		start = max(0, min(start, total-seconds))
	}
	if seconds < minReferencePiece {
		return skip("too short", nil)
	}
	piece, err := b.Reference(ctx, data, start, seconds)
	if err != nil {
		return skip("could not be cut", err)
	}
	url, err := b.Uploader.Upload(ctx, req.ReferenceMediaID+"."+job.ID+".mp4", "video/mp4", piece)
	if err != nil {
		return skip("could not be hosted", err)
	}
	return url
}
