package httpserver

import (
	"context"
	"errors"
	"math"
	"net/http"
	"strconv"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
	"github.com/Ferousco-dev/beyond-social/server/internal/longplan"
)

// LongPlanner cuts a long video into parts. *longplan.Planner is the real one.
type LongPlanner interface {
	Plan(ctx context.Context, in longplan.Input) ([]longplan.Part, error)
	// Adjust makes the rest of a video fit an edit made by hand.
	Adjust(ctx context.Context, in longplan.Adjustment) ([]longplan.Part, error)
}

// longPlansPerHour caps the free planning calls, which cost a model call each.
const longPlansPerHour = 30

// lineAdjustsPerHour caps the free adjusting of hand edits, which come more often than whole plans.
const lineAdjustsPerHour = 120

// planLongVideo returns what each part of a long video shows and says, and
// which parts are said to the camera. Any failure tells the browser to cut the
// script itself, so a video is never held up by the plan.
func (a *App) planLongVideo(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		Setting string `json:"setting"`
		Story   string `json:"story"`
		Seconds []int  `json:"seconds"`
		// Tour is set when the parts are the person's own footage and the words are said over it.
		Tour   bool     `json:"tour"`
		Rooms  []string `json:"rooms"`
		Change string   `json:"change"`
		// Person and Pictures are the owner's own photos, opened only if they are theirs.
		Person   string   `json:"person"`
		Pictures []string `json:"pictures"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	if allowed, wait := a.longPlans.allow(identity.UserID); !allowed {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "you have planned many long videos this hour; try again later")
		return
	}
	parts, err := a.deps.LongPlans.Plan(r.Context(), longplan.Input{Setting: req.Setting, Story: req.Story, Seconds: req.Seconds, Tour: req.Tour, Rooms: req.Rooms, Change: req.Change, UserID: identity.UserID, Person: req.Person, Pictures: req.Pictures})
	switch {
	case errors.Is(err, longplan.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", "this video could not be split into parts; check the script and length, then try again")
	case err != nil:
		writeError(w, http.StatusBadGateway, "provider_unavailable", "we could not plan this video right now; try again in a few minutes")
	default:
		writeData(w, http.StatusOK, parts)
	}
}

// adjustLines makes a video fit an edit made by hand. When it fails the page
// keeps the edit as it was typed.
func (a *App) adjustLines(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		Lines  []longplan.Line `json:"lines"`
		Line   int             `json:"line"`
		Edited longplan.Edited `json:"edited"`
		Tour   bool            `json:"tour"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	if allowed, wait := a.lineAdjusts.allow(identity.UserID); !allowed {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "you have made many edits this hour; try again later")
		return
	}
	parts, err := a.deps.LongPlans.Adjust(r.Context(), longplan.Adjustment{Lines: req.Lines, Line: req.Line, Edited: req.Edited, Tour: req.Tour})
	switch {
	case errors.Is(err, longplan.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", "this edit could not be read; check the lines, then try again")
	case err != nil:
		writeError(w, http.StatusBadGateway, "provider_unavailable", "we could not adjust the video to your edit right now")
	default:
		writeData(w, http.StatusOK, parts)
	}
}

// TalkingSceneSubmitter queues a talking part. *kietools.TalkingScenes is the real one.
type TalkingSceneSubmitter interface {
	Submit(ctx context.Context, userID string, in kietools.TalkingScene, key string) (jobs.Job, bool, error)
}

// createTalkingScene lip-syncs a finished voice to the part's face. The
// browser makes the voice first, so the mouth follows a real recording.
func (a *App) createTalkingScene(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		VoiceJobID   string `json:"voice_job_id"`
		ImageMediaID string `json:"image_media_id"`
		Look         string `json:"look"`
		AspectRatio  string `json:"aspect_ratio"`
		Prompt       string `json:"prompt"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	job, isNew, err := a.deps.TalkingScenes.Submit(r.Context(), identity.UserID, kietools.TalkingScene{
		VoiceJobID: req.VoiceJobID, ImageMediaID: req.ImageMediaID, Look: req.Look, AspectRatio: req.AspectRatio, Prompt: req.Prompt,
	}, r.Header.Get("Idempotency-Key"))
	switch {
	case errors.Is(err, kietools.ErrVoiceNotReady):
		writeError(w, http.StatusConflict, "not_ready", "the voice for this part is not ready yet")
	case errors.Is(err, kietools.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", "this part of the video could not be started; try it again")
	case errors.Is(err, kietools.ErrTooManyBusy):
		w.Header().Set("Retry-After", "30")
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "you have too many videos in progress; wait for one to finish")
	case writeCreditError(w, err):
	case err != nil:
		writeInternal(w, r, err)
	case isNew:
		writeData(w, http.StatusAccepted, job)
	default:
		writeData(w, http.StatusOK, job)
	}
}
