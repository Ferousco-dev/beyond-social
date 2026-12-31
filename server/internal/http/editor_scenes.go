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
	Quote(ctx context.Context, seconds int, sound bool) (int, error)
	// Preview is what a checked clip sends to the video model. It makes nothing.
	Preview(ctx context.Context, userID string, r generate.Request) (generate.Preview, error)
}

// sceneBody is one clip as the site asks for it, to be made or only shown.
type sceneBody struct {
	Prompt      string `json:"prompt"`
	Seconds     int    `json:"seconds"`
	AspectRatio string `json:"aspect_ratio"`
	Sound       bool   `json:"sound"`
	NotifyEmail bool   `json:"notify_email"`
	videoRest
	ImageMediaID string `json:"image_media_id"`
	// PersonMediaID is a photo of the person the user picked, kept in every shot.
	PersonMediaID string `json:"person_media_id"`
	// VoiceMediaID is a recording of that person, so the words said in the clip are in their voice.
	VoiceMediaID string `json:"voice_media_id"`
	// Look says who is on camera and where, the same for every part of a long video.
	Look string `json:"look"`
	// PlaceMediaIDs are the person's own photos of the real place the clip is set in.
	PlaceMediaIDs []string `json:"place_media_ids"`
	// OnScreen is what a clip the person checked shows: "person" or "place".
	OnScreen string `json:"on_screen"`
	// FilmedBy is who holds the phone for the whole clip: "self", "other", or empty.
	FilmedBy string `json:"filmed_by"`
	// Language is what the words are said in, or empty to read it from them.
	Language string `json:"language"`
	// Camera and Manner are the person's own words for how the clip is filmed
	// and how they talk in it, or empty for ours.
	Camera string `json:"camera"`
	Manner string `json:"manner"`
	// ReferenceMediaID is the video whose movement the clip follows, from ReferenceStart seconds in.
	ReferenceMediaID string  `json:"reference_media_id"`
	ReferenceStart   float64 `json:"reference_start"`
	// Shots, when given, are the planned cuts of the clip, each with its own
	// description and length; they replace prompt and seconds.
	Shots []struct {
		Prompt  string `json:"prompt"`
		Seconds int    `json:"seconds"`
	} `json:"shots"`
}

func (b sceneBody) request() generate.Request {
	shots := []generate.Scene{{Prompt: b.Prompt, Seconds: b.Seconds}}
	if len(b.Shots) > 0 {
		shots = make([]generate.Scene, len(b.Shots))
		for i, shot := range b.Shots {
			shots[i] = generate.Scene{Prompt: shot.Prompt, Seconds: shot.Seconds}
		}
	}
	return generate.Request{
		Scenes:        shots,
		AspectRatio:   b.AspectRatio,
		Sound:         b.Sound,
		NotifyEmail:   b.NotifyEmail,
		ImageMediaID:  b.ImageMediaID,
		PersonMediaID: b.PersonMediaID,
		VoiceMediaID:  b.VoiceMediaID,
		Look:          strings.TrimSpace(b.Look),
		PlaceMediaIDs: b.PlaceMediaIDs,
		OnScreen:      b.OnScreen,
		FilmedBy:      b.FilmedBy,
		Language:      b.Language,
		Camera:        generate.OwnWords(b.Camera),
		Manner:        generate.OwnWords(b.Manner),

		ReferenceMediaID: b.ReferenceMediaID,
		ReferenceStart:   b.ReferenceStart,
	}
}

func (b sceneBody) files() []string {
	var ids []string
	for _, id := range append([]string{b.ImageMediaID, b.PersonMediaID, b.VoiceMediaID, b.ReferenceMediaID}, b.PlaceMediaIDs...) {
		if id != "" {
			ids = append(ids, id)
		}
	}
	return ids
}

// previewScene shows the person exactly what a checked clip will send, with
// nothing made, uploaded or paid for.
func (a *App) previewScene(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req sceneBody
	if !decodeJSON(w, r, &req) {
		return
	}
	if len(req.PlaceMediaIDs) > generate.MaxPlacePhotos || !a.ownsAll(r.Context(), identity.UserID, req.files()) {
		writeError(w, http.StatusBadRequest, "invalid_request", "a picture or voice in this request is not one of your files")
		return
	}
	shown, err := a.deps.Scenes.Preview(r.Context(), identity.UserID, req.request())
	switch {
	case errors.Is(err, generate.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", plain(err))
	case err != nil:
		writeInternal(w, r, err)
	default:
		writeData(w, http.StatusOK, shown)
	}
}

func (a *App) createScene(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req sceneBody
	if !decodeJSON(w, r, &req) {
		return
	}
	if !a.consented(w, r, identity.UserID, req.files()) {
		return
	}
	need := req.need()
	need.Sound = req.Sound
	for _, shot := range req.request().Scenes {
		need.ClipSeconds += max(shot.Seconds, 0)
	}
	if !a.canPayFor(w, r, identity.UserID, need) {
		return
	}
	job, isNew, err := a.deps.Scenes.Submit(r.Context(), identity.UserID, req.request(), r.Header.Get("Idempotency-Key"))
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
	credits, err := a.deps.Scenes.Quote(r.Context(), seconds, r.URL.Query().Get("sound") == "1")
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
