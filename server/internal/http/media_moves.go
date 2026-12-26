package httpserver

import (
	"errors"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/moves"
)

// readMoves finds the stick figure already drawn from a reference, so the same
// video is never read twice.
func (a *App) readMoves(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	id, valid := mediaID(w, r)
	if !ok || !valid {
		return
	}
	d, err := a.deps.Media.Moves(r.Context(), identity.UserID, id)
	if err != nil {
		a.mediaError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, d)
}

// keepMoves takes the points a browser read from the person's own reference and
// draws them. Only numbers arrive, so nobody's picture can be slipped in.
func (a *App) keepMoves(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	id, valid := mediaID(w, r)
	if !ok || !valid {
		return
	}
	if a.deps.DrawMoves == nil {
		writeError(w, http.StatusServiceUnavailable, "unavailable", "the movement could not be saved right now")
		return
	}
	var track moves.Track
	if !decodeJSONLimit(w, r, &track, moves.MaxBytes) {
		return
	}
	if err := track.Check(); err != nil {
		if errors.Is(err, moves.ErrNobody) {
			writeError(w, http.StatusUnprocessableEntity, "nobody_seen", "no person is seen moving in that video")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_request", "the movement in that video could not be read")
		return
	}
	if err := a.deps.Media.OwnVideo(r.Context(), identity.UserID, id); err != nil {
		a.mediaError(w, r, err)
		return
	}
	video, err := a.deps.DrawMoves(r.Context(), track)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	d, err := a.deps.Media.KeepMoves(r.Context(), identity.UserID, id, video)
	if err != nil {
		a.mediaError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, d)
}
