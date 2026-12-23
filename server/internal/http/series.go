package httpserver

import (
	"context"
	"errors"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/autofill"
	"github.com/Ferousco-dev/beyond-social/server/internal/series"
)

// Series groups a person's videos into episodes that share a cast.
type Series interface {
	List(ctx context.Context, userID string) ([]series.Series, error)
	Create(ctx context.Context, userID, name, look, aspectRatio string) (series.Series, error)
	Delete(ctx context.Context, userID, id string) error
	AddEpisode(ctx context.Context, userID, id, key, summary string) (series.Episode, error)
	Story(ctx context.Context, userID, id string) (series.Story, error)
}

func (a *App) listSeries(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	list, err := a.deps.Series.List(r.Context(), identity.UserID)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, list)
}

func (a *App) createSeries(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		Name        string `json:"name"`
		Look        string `json:"look"`
		AspectRatio string `json:"aspect_ratio"`
	}
	if !decodeJSONLimit(w, r, &req, 8<<10) {
		return
	}
	made, err := a.deps.Series.Create(r.Context(), identity.UserID, req.Name, req.Look, req.AspectRatio)
	if err != nil {
		writeSeriesError(w, r, err)
		return
	}
	writeData(w, http.StatusCreated, made)
}

func (a *App) deleteSeries(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	if err := a.deps.Series.Delete(r.Context(), identity.UserID, r.PathValue("id")); err != nil {
		writeSeriesError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// addSeriesEpisode records a video as the series' next episode. The video's
// key makes it count once however often it is sent.
func (a *App) addSeriesEpisode(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		Key     string `json:"key"`
		Summary string `json:"summary"`
	}
	if !decodeJSONLimit(w, r, &req, 8<<10) {
		return
	}
	episode, err := a.deps.Series.AddEpisode(r.Context(), identity.UserID, r.PathValue("id"), req.Key, req.Summary)
	if err != nil {
		writeSeriesError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, episode)
}

// episodeOf reads what the next episode of the person's series is written
// from. It answers the request itself when the series is not theirs or series
// are off.
func (a *App) episodeOf(w http.ResponseWriter, r *http.Request, userID, seriesID string) (autofill.Episode, bool) {
	if a.deps.Series == nil {
		writeSeriesError(w, r, series.ErrNotFound)
		return autofill.Episode{}, false
	}
	story, err := a.deps.Series.Story(r.Context(), userID, seriesID)
	if err != nil {
		writeSeriesError(w, r, err)
		return autofill.Episode{}, false
	}
	episode := autofill.Episode{Series: story.Name, Look: story.Look, Number: story.Next}
	for _, earlier := range story.Earlier {
		episode.Earlier = append(episode.Earlier, autofill.Earlier{Number: earlier.Number, Summary: earlier.Summary})
	}
	return episode, true
}

func writeSeriesError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, series.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", "give the series a name of up to 60 characters and a cast")
	case errors.Is(err, series.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "we could not find that series; it may have been removed, so refresh the page")
	case errors.Is(err, series.ErrFull):
		writeError(w, http.StatusConflict, "limit_reached", "you have reached the limit; remove a series you no longer use")
	default:
		writeInternal(w, r, err)
	}
}
