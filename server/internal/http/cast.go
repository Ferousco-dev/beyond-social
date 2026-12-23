package httpserver

import (
	"context"
	"errors"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/cast"
)

// Cast lists, renames and removes the people and places a person's videos
// were drawn with.
type Cast interface {
	List(ctx context.Context, userID string) ([]cast.Member, error)
	Rename(ctx context.Context, userID, id, name string) (cast.Member, error)
	Delete(ctx context.Context, userID, id string) error
}

func (a *App) listCast(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	list, err := a.deps.Cast.List(r.Context(), identity.UserID)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, list)
}

func (a *App) renameCastMember(w http.ResponseWriter, r *http.Request) {
	identity, id, ok := libraryAssetTarget(w, r)
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	member, err := a.deps.Cast.Rename(r.Context(), identity.UserID, id, req.Name)
	if err != nil {
		writeCastError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, member)
}

func (a *App) deleteCastMember(w http.ResponseWriter, r *http.Request) {
	identity, id, ok := libraryAssetTarget(w, r)
	if !ok {
		return
	}
	if err := a.deps.Cast.Delete(r.Context(), identity.UserID, id); err != nil {
		writeCastError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func writeCastError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, cast.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", "give them a name of up to 40 characters")
	case errors.Is(err, cast.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "we could not find them; they may have been removed, so refresh the page")
	default:
		writeInternal(w, r, err)
	}
}
