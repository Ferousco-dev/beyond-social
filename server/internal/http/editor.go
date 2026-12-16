package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/editor"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/google/uuid"
)

// editorBody is larger than the default JSON limit: a timeline is a document.
const editorBody int64 = editor.MaxDocumentBytes + 4<<10

func (a *App) editorIdentity(w http.ResponseWriter, r *http.Request) (string, bool) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return "", false
	}
	return identity.UserID, true
}

func (a *App) editorID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := r.PathValue("id")
	if _, err := uuid.Parse(id); err != nil {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that project; it may have been deleted, so refresh the page")
		return "", false
	}
	return id, true
}

func (a *App) editorError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, editor.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", err.Error())
	case errors.Is(err, editor.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "we could not find that project; it may have been deleted, so refresh the page")
	case errors.Is(err, editor.ErrStale):
		writeError(w, http.StatusConflict, "stale_project", "this project was changed somewhere else; reload it")
	case errors.Is(err, editor.ErrLimit):
		writeError(w, http.StatusConflict, "project_limit", "you have reached the project limit; delete a project to make room")
	default:
		writeInternal(w, r, err)
	}
}

func (a *App) listEditorProjects(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.editorIdentity(w, r)
	if !ok {
		return
	}
	limit, err := intParam(r, "limit", editor.MaxProjects, 1, editor.MaxProjects)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", err.Error())
		return
	}
	items, err := a.deps.Editor.List(r.Context(), userID, limit)
	if err != nil {
		a.editorError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, items)
}

func (a *App) createEditorProject(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.editorIdentity(w, r)
	if !ok {
		return
	}
	var req struct {
		Title    string          `json:"title"`
		Document json.RawMessage `json:"document"`
	}
	if !decodeJSONLimit(w, r, &req, editorBody) {
		return
	}
	if req.Title == "" {
		req.Title = "Untitled project"
	}
	if len(req.Document) == 0 {
		req.Document = json.RawMessage(`{}`)
	}
	title, err := editor.ValidateTitle(req.Title)
	if err == nil {
		err = editor.ValidateDocument(req.Document)
	}
	if err != nil {
		a.editorError(w, r, err)
		return
	}
	project, err := a.deps.Editor.Create(r.Context(), userID, title, req.Document)
	if err != nil {
		a.editorError(w, r, err)
		return
	}
	writeData(w, http.StatusCreated, project)
}

func (a *App) getEditorProject(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.editorIdentity(w, r)
	if !ok {
		return
	}
	id, ok := a.editorID(w, r)
	if !ok {
		return
	}
	project, err := a.deps.Editor.Get(r.Context(), userID, id)
	if err != nil {
		a.editorError(w, r, err)
		return
	}
	// The files the timeline plays come with it, so the page does not make a
	// second round of requests before the first frame.
	writeData(w, http.StatusOK, editorProjectView{Project: project, MediaURLs: a.projectLinks(r.Context(), userID, project.Document)})
}

// editorProjectView is a project plus the links for the files its timeline uses.
type editorProjectView struct {
	editor.Project
	MediaURLs map[string]media.Link `json:"media_urls,omitempty"`
}

var mediaRefPattern = regexp.MustCompile(`media:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})`)

// projectLinks signs every uploaded file a document refers to. Ownership is
// checked per file, so a document naming someone else's file gets nothing for it.
func (a *App) projectLinks(ctx context.Context, userID string, document []byte) map[string]media.Link {
	if a.deps.Media == nil {
		return nil
	}
	seen := map[string]bool{}
	var ids []string
	for _, match := range mediaRefPattern.FindAllSubmatch(document, -1) {
		id := strings.ToLower(string(match[1]))
		if !seen[id] && len(ids) < media.MaxLinks {
			seen[id] = true
			ids = append(ids, id)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	return a.deps.Media.ViewLinks(ctx, userID, ids)
}

func (a *App) saveEditorProject(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.editorIdentity(w, r)
	if !ok {
		return
	}
	id, ok := a.editorID(w, r)
	if !ok {
		return
	}
	var req struct {
		Title           string          `json:"title"`
		Document        json.RawMessage `json:"document"`
		ExpectedVersion int             `json:"expected_version"`
	}
	if !decodeJSONLimit(w, r, &req, editorBody) {
		return
	}
	title, err := editor.ValidateTitle(req.Title)
	if err == nil {
		err = editor.ValidateDocument(req.Document)
	}
	if err == nil && req.ExpectedVersion < 1 {
		err = editor.ErrInvalid
	}
	if err != nil {
		a.editorError(w, r, err)
		return
	}
	project, err := a.deps.Editor.Save(r.Context(), userID, id, title, req.Document, req.ExpectedVersion)
	if err != nil {
		a.editorError(w, r, err)
		return
	}
	writeData(w, http.StatusOK, project)
}

func (a *App) deleteEditorProject(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.editorIdentity(w, r)
	if !ok {
		return
	}
	id, ok := a.editorID(w, r)
	if !ok {
		return
	}
	if err := a.deps.Editor.Delete(r.Context(), userID, id); err != nil {
		a.editorError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *App) conversationEditor(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.editorIdentity(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := uuid.Parse(id); err != nil {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that conversation; it may have been deleted, so refresh the page")
		return
	}
	project, err := a.deps.Editor.ForConversation(r.Context(), userID, id)
	if errors.Is(err, editor.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that conversation; it may have been deleted, so refresh the page")
		return
	}
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, project)
}

// saveEditorPoster keeps the still the editor took of a project's video.
func (a *App) saveEditorPoster(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.editorIdentity(w, r)
	if !ok {
		return
	}
	id, ok := a.editorID(w, r)
	if !ok {
		return
	}
	if a.deps.EditorPosters == nil {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that project; it may have been deleted, so refresh the page")
		return
	}
	var req struct {
		JPEG []byte `json:"jpeg"`
	}
	if !decodeJSONLimit(w, r, &req, editor.MaxPosterBytes*2) {
		return
	}
	if err := editor.ValidatePoster(req.JPEG); err != nil {
		a.editorError(w, r, err)
		return
	}
	if err := a.deps.EditorPosters.SetPoster(r.Context(), userID, id, req.JPEG); err != nil {
		a.editorError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// getEditorPoster serves a project's still to its owner only.
func (a *App) getEditorPoster(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.editorIdentity(w, r)
	if !ok {
		return
	}
	id, ok := a.editorID(w, r)
	if !ok {
		return
	}
	if a.deps.EditorPosters == nil {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that project; it may have been deleted, so refresh the page")
		return
	}
	data, err := a.deps.EditorPosters.Poster(r.Context(), userID, id)
	if err != nil {
		a.editorError(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, max-age=300")
	_, _ = w.Write(data)
}
