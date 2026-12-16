package httpserver

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
	"github.com/google/uuid"
)

// createMusic starts background music for a video: one paid request that makes
// two instrumental tracks. Its progress is read from GET /api/v1/jobs/{id}.
func (a *App) createMusic(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		Style   string `json:"style"`
		Seconds int    `json:"seconds"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	args := map[string]any{"style": strings.TrimSpace(req.Style), "seconds": float64(req.Seconds)}
	if _, err := kietools.ParseMusic(args); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", strings.TrimPrefix(err.Error(), kietools.ErrInvalid.Error()+": "))
		return
	}
	job, isNew, err := a.deps.Voiceover.Submit(r.Context(), identity.UserID, kietools.JobMusic, args, r.Header.Get("Idempotency-Key"))
	switch {
	case err == nil && isNew:
		writeData(w, http.StatusAccepted, job)
	case err == nil:
		writeData(w, http.StatusOK, job)
	case errors.Is(err, kietools.ErrTooManyBusy):
		w.Header().Set("Retry-After", "30")
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "you are already making music; wait for it to finish")
	case writeCreditError(w, err):
	default:
		writeInternal(w, r, err)
	}
}

// trackJobID names the copy of one track, so keeping it twice makes one file.
// The first track is named after the job itself.
func trackJobID(jobID string, track int) string {
	if track == 0 {
		return jobID
	}
	return uuid.NewSHA1(uuid.MustParse(jobID), []byte("track-"+strconv.Itoa(track))).String()
}

// adoptMusic copies one finished track into the user's own storage.
func (a *App) adoptMusic(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	id := r.PathValue("id")
	track, err := strconv.Atoi(r.URL.Query().Get("track"))
	if _, parseErr := uuid.Parse(id); parseErr != nil || err != nil || track < 0 {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that music; it may have been deleted, so refresh the page")
		return
	}
	job, err := a.deps.Jobs.Get(r.Context(), identity.UserID, id)
	if errors.Is(err, jobs.ErrNotFound) || (err == nil && job.Type != kietools.JobMusic) {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that music; it may have been deleted, so refresh the page")
		return
	}
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	if job.Status != jobs.StatusCompleted {
		writeError(w, http.StatusConflict, "not_ready", "the music is not finished yet")
		return
	}
	source := musicTrack(job.Result, track)
	if source == "" {
		writeError(w, http.StatusNotFound, "not_found", "that track was not made")
		return
	}
	d, err := a.deps.Media.AdoptAudio(r.Context(), identity.UserID, trackJobID(job.ID, track), source, "AI music "+strconv.Itoa(track+1))
	if err != nil {
		a.mediaError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, d)
}

// musicTrack is the address of one finished track, or "" when there is none.
func musicTrack(result map[string]any, track int) string {
	key := kietools.ResultKeys[kietools.JobMusic]
	if list, ok := result[key+"s"].([]any); ok {
		if track < len(list) {
			s, _ := list[track].(string)
			return s
		}
		return ""
	}
	if s, ok := result[key+"s"].([]string); ok {
		if track < len(s) {
			return s[track]
		}
		return ""
	}
	if track == 0 {
		s, _ := result[key].(string)
		return s
	}
	return ""
}
