package httpserver

import (
	"context"
	"errors"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/analysis"
	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/shortlink"
	"github.com/google/uuid"
)

// LibraryGroups files library assets into named groups, such as one person or
// one product, so a video can take a whole group at once.
type LibraryGroups interface {
	ListGroups(ctx context.Context, userID string) ([]assetlib.Group, error)
	CreateGroup(ctx context.Context, userID, name, kind string) (assetlib.Group, error)
	RenameGroup(ctx context.Context, userID, id, name string) (assetlib.Group, error)
	KeepGroup(ctx context.Context, userID, id string) (assetlib.Group, error)
	NoteGroup(ctx context.Context, userID, id, about string) (assetlib.Group, error)
	ShareVoice(ctx context.Context, userID, id string, shared bool) (assetlib.Group, error)
	SaveReference(ctx context.Context, userID, id string, ref assetlib.Reference) ([]assetlib.Group, error)
	RemoveReference(ctx context.Context, userID, id string) (assetlib.Group, error)
	ShareReference(ctx context.Context, userID, id string, shared bool) (assetlib.Group, error)
	DeleteGroup(ctx context.Context, userID, id string) error
	Assign(ctx context.Context, userID, assetID, groupID string) (assetlib.Asset, error)
}

func (a *App) listLibraryGroups(w http.ResponseWriter, r *http.Request) {
	identity, ok := a.groupsReady(w, r)
	if !ok {
		return
	}
	list, err := a.deps.LibraryGroups.ListGroups(r.Context(), identity.UserID)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, list)
}

func (a *App) createLibraryGroup(w http.ResponseWriter, r *http.Request) {
	identity, ok := a.groupsReady(w, r)
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
		// Kind is "import" for the files brought in for one video.
		Kind string `json:"kind"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	group, err := a.deps.LibraryGroups.CreateGroup(r.Context(), identity.UserID, req.Name, req.Kind)
	if err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	writeData(w, http.StatusCreated, group)
}

func (a *App) renameLibraryGroup(w http.ResponseWriter, r *http.Request) {
	identity, id, ok := a.groupTarget(w, r)
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	group, err := a.deps.LibraryGroups.RenameGroup(r.Context(), identity.UserID, id, req.Name)
	if err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, group)
}

// keepLibraryGroup gives what was imported for one video a card of its own.
func (a *App) keepLibraryGroup(w http.ResponseWriter, r *http.Request) {
	identity, id, ok := a.groupTarget(w, r)
	if !ok {
		return
	}
	group, err := a.deps.LibraryGroups.KeepGroup(r.Context(), identity.UserID, id)
	if err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, group)
}

// noteLibraryGroup saves what the person wrote about a group.
func (a *App) noteLibraryGroup(w http.ResponseWriter, r *http.Request) {
	identity, id, ok := a.groupTarget(w, r)
	if !ok {
		return
	}
	var req struct {
		About string `json:"about"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	group, err := a.deps.LibraryGroups.NoteGroup(r.Context(), identity.UserID, id, req.About)
	if err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, group)
}

// shareLibraryGroupVoice puts the voice saved at setup on one group, or takes it off.
func (a *App) shareLibraryGroupVoice(w http.ResponseWriter, r *http.Request) {
	a.shareOnGroup(w, r, func(ctx context.Context, userID, id string, shared bool) (assetlib.Group, error) {
		return a.deps.LibraryGroups.ShareVoice(ctx, userID, id, shared)
	})
}

// shareLibraryGroupReference puts the shared reference video on one group, or takes it off.
func (a *App) shareLibraryGroupReference(w http.ResponseWriter, r *http.Request) {
	a.shareOnGroup(w, r, func(ctx context.Context, userID, id string, shared bool) (assetlib.Group, error) {
		return a.deps.LibraryGroups.ShareReference(ctx, userID, id, shared)
	})
}

// saveLibraryGroupReference saves a video for a group's videos to follow.
func (a *App) saveLibraryGroupReference(w http.ResponseWriter, r *http.Request) {
	identity, id, ok := a.groupTarget(w, r)
	if !ok {
		return
	}
	var ref assetlib.Reference
	if !decodeJSON(w, r, &ref) {
		return
	}
	if link, known := analysis.ParseLink(ref.URL); known {
		ref.URL = link.URL
	} else if !shortlink.IsShort(ref.URL) {
		writeError(w, http.StatusBadRequest, "invalid_request", "use a link to a TikTok, Instagram or YouTube video")
		return
	}
	if ref.MediaID != "" {
		if _, err := uuid.Parse(ref.MediaID); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_request", "that video did not save; add it again")
			return
		}
	}
	groups, err := a.deps.LibraryGroups.SaveReference(r.Context(), identity.UserID, id, ref)
	if err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, groups)
}

// removeLibraryGroupReference takes away the reference saved on this group itself.
func (a *App) removeLibraryGroupReference(w http.ResponseWriter, r *http.Request) {
	identity, id, ok := a.groupTarget(w, r)
	if !ok {
		return
	}
	group, err := a.deps.LibraryGroups.RemoveReference(r.Context(), identity.UserID, id)
	if err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, group)
}

func (a *App) shareOnGroup(w http.ResponseWriter, r *http.Request, share func(ctx context.Context, userID, id string, shared bool) (assetlib.Group, error)) {
	identity, id, ok := a.groupTarget(w, r)
	if !ok {
		return
	}
	var req struct {
		Shared *bool `json:"shared"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Shared == nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "that did not save; refresh the page and try again")
		return
	}
	group, err := share(r.Context(), identity.UserID, id, *req.Shared)
	if err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, group)
}

func (a *App) deleteLibraryGroup(w http.ResponseWriter, r *http.Request) {
	identity, id, ok := a.groupTarget(w, r)
	if !ok {
		return
	}
	if err := a.deps.LibraryGroups.DeleteGroup(r.Context(), identity.UserID, id); err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// assignLibraryGroup puts an asset in a group; an empty group_id takes it out.
func (a *App) assignLibraryGroup(w http.ResponseWriter, r *http.Request) {
	if a.deps.LibraryGroups == nil {
		writeError(w, http.StatusNotFound, "not_found", "groups cannot be opened right now; try again in a few minutes")
		return
	}
	identity, id, ok := libraryAssetTarget(w, r)
	if !ok {
		return
	}
	var req struct {
		GroupID string `json:"group_id"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.GroupID != "" {
		if _, err := uuid.Parse(req.GroupID); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_request", "we could not find that; refresh the page and try again")
			return
		}
	}
	asset, err := a.deps.LibraryGroups.Assign(r.Context(), identity.UserID, id, req.GroupID)
	if err != nil {
		writeLibraryGroupError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, asset)
}

func (a *App) groupsReady(w http.ResponseWriter, r *http.Request) (auth.Identity, bool) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return auth.Identity{}, false
	}
	if a.deps.LibraryGroups == nil {
		writeError(w, http.StatusNotFound, "not_found", "groups cannot be opened right now; try again in a few minutes")
		return auth.Identity{}, false
	}
	return identity, true
}

func (a *App) groupTarget(w http.ResponseWriter, r *http.Request) (auth.Identity, string, bool) {
	identity, ok := a.groupsReady(w, r)
	if !ok {
		return auth.Identity{}, "", false
	}
	id := r.PathValue("id")
	if _, err := uuid.Parse(id); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "we could not find that; refresh the page and try again")
		return auth.Identity{}, "", false
	}
	return identity, id, true
}

func writeLibraryGroupError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, assetlib.ErrGroupNameTaken):
		writeError(w, http.StatusConflict, "name_taken", plain(err))
	case errors.Is(err, assetlib.ErrTooManyGroups):
		writeError(w, http.StatusConflict, "too_many_groups", plain(err))
	case errors.Is(err, assetlib.ErrGroupNotFound):
		writeError(w, http.StatusNotFound, "not_found", "we could not find that group; it may have been deleted, so refresh the page")
	default:
		writeLibraryAssetError(w, r, err)
	}
}
