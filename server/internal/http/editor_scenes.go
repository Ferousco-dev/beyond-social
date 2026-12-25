package httpserver

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

// SceneService makes one new AI video clip for the editor and says what it costs.
type SceneService interface {
	Submit(ctx context.Context, userID string, r generate.Request, key string) (jobs.Job, bool, error)
	Quote(ctx context.Context, seconds int, sound, reference bool) (int, error)
}

func (a *App) createScene(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		Prompt       string `json:"prompt"`
		Seconds      int    `json:"seconds"`
		AspectRatio  string `json:"aspect_ratio"`
		Sound        bool   `json:"sound"`
		NotifyEmail  bool   `json:"notify_email"`
		ImageMediaID string `json:"image_media_id"`
		// PersonMediaID is a photo of the person the user picked, kept in every shot.
		PersonMediaID string `json:"person_media_id"`
		// VoiceMediaID is a recording of that person, so the words said in the clip are in their voice.
		VoiceMediaID string `json:"voice_media_id"`
		// Look says who is on camera and where, the same for every part of a long video.
		Look string `json:"look"`
		// PlaceMediaIDs are the person's own photos of the real place the clip is set in.
		PlaceMediaIDs []string `json:"place_media_ids"`
		// ReferenceMediaID is a video whose camera moves the clip copies, from ReferenceStart seconds in.
		ReferenceMediaID string  `json:"reference_media_id"`
		ReferenceStart   float64 `json:"reference_start"`
		// Shots, when given, are the planned cuts of the clip, each with its own
		// description and length; they replace prompt and seconds.
		Shots []struct {
			Prompt  string `json:"prompt"`
			Seconds int    `json:"seconds"`
		} `json:"shots"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	shots := []generate.Scene{{Prompt: req.Prompt, Seconds: req.Seconds}}
	if len(req.Shots) > 0 {
		shots = make([]generate.Scene, len(req.Shots))
		for i, shot := range req.Shots {
			shots[i] = generate.Scene{Prompt: shot.Prompt, Seconds: shot.Seconds}
		}
	}
	job, isNew, err := a.deps.Scenes.Submit(r.Context(), identity.UserID, generate.Request{
		Scenes:           shots,
		AspectRatio:      req.AspectRatio,
		Sound:            req.Sound,
		NotifyEmail:      req.NotifyEmail,
		ImageMediaID:     req.ImageMediaID,
		PersonMediaID:    req.PersonMediaID,
		VoiceMediaID:     req.VoiceMediaID,
		Look:             strings.TrimSpace(req.Look),
		PlaceMediaIDs:    req.PlaceMediaIDs,
		ReferenceMediaID: req.ReferenceMediaID,
		ReferenceStart:   req.ReferenceStart,
	}, r.Header.Get("Idempotency-Key"))
	switch {
	case errors.Is(err, generate.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", plain(err))
	case errors.Is(err, generate.ErrTooManyBusy):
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

func (a *App) sceneQuote(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	seconds, err := intParam(r, "seconds", generate.MinClipSeconds, generate.MinClipSeconds, generate.MaxClipSeconds)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", plain(err))
		return
	}
	credits, err := a.deps.Scenes.Quote(r.Context(), seconds, r.URL.Query().Get("sound") == "1", r.URL.Query().Get("reference") == "1")
	if err != nil {
		if !writeCreditError(w, err) {
			writeInternal(w, r, err)
		}
		return
	}
	credits, err = a.priceFor(r.Context(), identity.UserID, credits)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, map[string]int{"credits": credits, "seconds": seconds})
}
