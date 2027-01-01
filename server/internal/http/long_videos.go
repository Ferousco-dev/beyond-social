package httpserver

import (
	"context"
	"errors"
	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"log/slog"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/longvideo"
	"github.com/Ferousco-dev/beyond-social/server/internal/scenes"
	"github.com/google/uuid"
)

// LongVideoService makes long videos on the server and reports their progress.
type LongVideoService interface {
	Create(ctx context.Context, v longvideo.Video, key string) (longvideo.Video, bool, error)
	Get(ctx context.Context, userID, id string) (longvideo.Video, error)
	Recent(ctx context.Context, userID string) ([]longvideo.Video, error)
}

// recentLongVideo is one row of the person's work list: which project, and how far along.
type recentLongVideo struct {
	ProjectID string `json:"project_id"`
	State     string `json:"state"`
	Progress  int    `json:"progress"`
}

// maxPartPlacePhotos mirrors generate.MaxPlacePhotos; the long video service checks it again.
const maxPartPlacePhotos = 8

func (a *App) recentLongVideos(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	videos, err := a.deps.LongVideos.Recent(r.Context(), identity.UserID)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	rows := make([]recentLongVideo, 0, len(videos))
	for _, v := range videos {
		rows = append(rows, recentLongVideo{ProjectID: v.ProjectID, State: string(v.State), Progress: v.Progress()})
	}
	writeData(w, http.StatusOK, rows)
}

// longVideoView is what the browser sees: progress and the files that are in,
// never the jobs or keys behind them.
type longVideoView struct {
	ID       string `json:"id"`
	State    string `json:"state"`
	Progress int    `json:"progress"`
	Message  string `json:"message,omitempty"`
	// Trouble says a part failed while the rest is still being made.
	Trouble string         `json:"trouble,omitempty"`
	Parts   []longPartView `json:"parts"`
}

type longPartView struct {
	State        string `json:"state"`
	Fault        string `json:"fault,omitempty"`
	Seconds      int    `json:"seconds"`
	MediaID      string `json:"media_id,omitempty"`
	VoiceMediaID string `json:"voice_media_id,omitempty"`
	// Voice is "cloning" while the person's own voice is being put on the
	// clip and "done" once it is there. Empty for a clip that keeps its voice.
	Voice         string  `json:"voice,omitempty"`
	InTake        bool    `json:"in_take,omitempty"`
	SourceSeconds float64 `json:"source_seconds,omitempty"`
	TrimIn        float64 `json:"trim_in,omitempty"`
}

func viewLongVideo(v longvideo.Video) longVideoView {
	parts := make([]longPartView, len(v.Parts))
	for i, p := range v.Parts {
		parts[i] = longPartView{State: string(p.State), Fault: string(p.Fault()), Seconds: p.Seconds, MediaID: p.MediaID, VoiceMediaID: p.VoiceMediaID, InTake: p.InTake, SourceSeconds: p.SourceSeconds, TrimIn: p.TrimIn}
	}
	return longVideoView{ID: v.ID, State: string(v.State), Progress: v.Progress(), Message: v.Message, Trouble: v.Trouble(), Parts: parts}
}

func (a *App) createLongVideo(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		ProjectID    string `json:"project_id"`
		AspectRatio  string `json:"aspect_ratio"`
		Sound        bool   `json:"sound"`
		Look         string `json:"look"`
		Voice        string `json:"voice"`
		ImageMediaID string `json:"image_media_id"`
		NotifyEmail  bool   `json:"notify_email"`
		Parts        []struct {
			Key           string   `json:"key"`
			VoiceKey      string   `json:"voice_key"`
			VoiceMediaID  string   `json:"voice_media_id"`
			InTake        bool     `json:"in_take"`
			Prompt        string   `json:"prompt"`
			Seconds       int      `json:"seconds"`
			Says          string   `json:"says"`
			Talk          bool     `json:"talk"`
			Spoken        bool     `json:"spoken"`
			ImageMediaID  string   `json:"image_media_id"`
			PersonMediaID string   `json:"person_media_id"`
			PersonVoiceID string   `json:"person_voice_media_id"`
			PlaceMediaIDs []string `json:"place_media_ids"`
			OnScreen      string   `json:"on_screen"`
			FilmedBy      string   `json:"filmed_by"`
			Language      string   `json:"language"`
			Camera        string   `json:"camera"`
			Manner        string   `json:"manner"`
			ReferenceID   string   `json:"reference_media_id"`
			ReferenceFrom float64  `json:"reference_start"`
			MediaID       string   `json:"media_id"`
			SourceSeconds float64  `json:"source_seconds"`
			TrimIn        float64  `json:"trim_in"`
			Shots         []struct {
				Prompt  string `json:"prompt"`
				Seconds int    `json:"seconds"`
			} `json:"shots"`
		} `json:"parts"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	if len(req.Parts) > longvideo.MaxParts {
		writeError(w, http.StatusBadRequest, "invalid_request", "a long video has at most 24 parts")
		return
	}
	v := longvideo.Video{
		UserID: identity.UserID, ProjectID: req.ProjectID, AspectRatio: req.AspectRatio, Sound: req.Sound,
		Look: req.Look, Voice: req.Voice, ImageMediaID: req.ImageMediaID, NotifyEmail: req.NotifyEmail,
		Parts: make([]longvideo.Part, len(req.Parts)),
	}
	files := []string{}
	if req.ImageMediaID != "" {
		files = append(files, req.ImageMediaID)
	}
	for i, p := range req.Parts {
		v.Parts[i] = longvideo.Part{Key: p.Key, VoiceKey: p.VoiceKey, VoiceMediaID: p.VoiceMediaID, Prompt: p.Prompt, Seconds: p.Seconds, Says: p.Says, Talk: p.Talk, Spoken: p.Spoken, ImageMediaID: p.ImageMediaID, PersonMediaID: p.PersonMediaID, PersonVoiceMediaID: p.PersonVoiceID, PlaceMediaIDs: p.PlaceMediaIDs,
			OnScreen: p.OnScreen, FilmedBy: p.FilmedBy, Language: p.Language, Camera: p.Camera, Manner: p.Manner, ReferenceMediaID: p.ReferenceID, ReferenceStart: p.ReferenceFrom,
			MediaID: p.MediaID, InTake: p.InTake, SourceSeconds: p.SourceSeconds, TrimIn: p.TrimIn}
		if len(p.Shots) > scenes.MaxShots {
			writeError(w, http.StatusBadRequest, "invalid_request", "a part has at most 5 shots")
			return
		}
		for _, shot := range p.Shots {
			v.Parts[i].Shots = append(v.Parts[i].Shots, longvideo.Shot{Prompt: shot.Prompt, Seconds: shot.Seconds})
		}
		if len(p.PlaceMediaIDs) > maxPartPlacePhotos {
			writeError(w, http.StatusBadRequest, "invalid_request", "a part follows at most 8 photos of its place")
			return
		}
		for _, id := range append([]string{p.ImageMediaID, p.PersonMediaID, p.PersonVoiceID, p.MediaID, p.VoiceMediaID, p.ReferenceID}, p.PlaceMediaIDs...) {
			if id != "" {
				files = append(files, id)
			}
		}
	}
	if !a.ownsAll(r.Context(), identity.UserID, files) {
		writeError(w, http.StatusBadRequest, "invalid_request", "a picture or video in this request is not one of your files")
		return
	}
	if !a.consented(w, r, identity.UserID, files) {
		return
	}
	created, isNew, err := a.deps.LongVideos.Create(r.Context(), v, r.Header.Get("Idempotency-Key"))
	switch {
	case errors.Is(err, longvideo.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", plain(err))
	case errors.Is(err, longvideo.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "we could not find that project; it may have been deleted, so refresh the page")
	case a.writeFundsError(w, r, err):
	case writeCreditError(w, err):
	case err != nil:
		writeInternal(w, r, err)
	case isNew:
		writeData(w, http.StatusAccepted, viewLongVideo(created))
	default:
		writeData(w, http.StatusOK, viewLongVideo(created))
	}
}

// ownsAll reports whether every file is the person's own: only their own files get links.
// consented refuses a video that uses a face or voice nobody has ticked
// permission for, and writes the reply when it does.
func (a *App) consented(w http.ResponseWriter, r *http.Request, userID string, files []string) bool {
	if len(files) == 0 || a.deps.AssetLibrary == nil {
		return true
	}
	saved, err := a.deps.AssetLibrary.List(r.Context(), userID)
	if err != nil {
		writeInternal(w, r, err)
		return false
	}
	if _, waiting := assetlib.Unconsented(saved, files); waiting {
		writeError(w, http.StatusBadRequest, "consent_needed", "tick the permission box in Assets for this face or voice first")
		return false
	}
	return true
}

func (a *App) ownsAll(ctx context.Context, userID string, ids []string) bool {
	if len(ids) == 0 {
		return true
	}
	for _, id := range ids {
		if _, err := uuid.Parse(id); err != nil {
			return false
		}
	}
	links := a.deps.Media.ViewLinks(ctx, userID, ids)
	for _, id := range ids {
		if _, ok := links[id]; !ok {
			return false
		}
	}
	return true
}

func (a *App) getLongVideo(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	id := r.PathValue("id")
	if _, err := uuid.Parse(id); err != nil {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that long video; it may have been deleted, so refresh the page")
		return
	}
	v, err := a.deps.LongVideos.Get(r.Context(), identity.UserID, id)
	if errors.Is(err, longvideo.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that long video; it may have been deleted, so refresh the page")
		return
	}
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	view := viewLongVideo(v)
	a.voicesOf(r.Context(), identity.UserID, v, view.Parts)
	writeData(w, http.StatusOK, view)
}

// voicesOf says which clips are getting the person's own voice. It is one
// read for the whole video, and a failure only leaves the bar unshown.
func (a *App) voicesOf(ctx context.Context, userID string, v longvideo.Video, parts []longPartView) {
	if a.deps.VoiceStates == nil {
		return
	}
	var ids []string
	for _, p := range v.Parts {
		if p.JobID != "" && p.MediaID != "" {
			ids = append(ids, p.JobID)
		}
	}
	if len(ids) == 0 {
		return
	}
	states, err := a.deps.VoiceStates(ctx, userID, ids)
	if err != nil {
		slog.Warn("long video: read voice states", "id", v.ID, "error", err)
		return
	}
	for i, p := range v.Parts {
		if i < len(parts) && p.MediaID != "" {
			parts[i].Voice = states[p.JobID]
		}
	}
}
