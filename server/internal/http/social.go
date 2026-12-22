package httpserver

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/social"
)

// SocialService is what the connection endpoints need.
type SocialService interface {
	List(ctx context.Context, userID string) ([]social.Status, error)
	Begin(ctx context.Context, userID string, p social.Platform) (string, error)
	Complete(ctx context.Context, userID string, p social.Platform, code, state string) error
	Disconnect(ctx context.Context, userID string, p social.Platform) error
}

func platformParam(w http.ResponseWriter, r *http.Request) (social.Platform, bool) {
	p := social.Platform(r.PathValue("platform"))
	if !p.Valid() {
		writeError(w, http.StatusNotFound, "not_found", "choose TikTok, Instagram or YouTube")
		return "", false
	}
	return p, true
}

func (a *App) listSocial(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	list, err := a.deps.Social.List(r.Context(), identity.UserID)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, list)
}

func (a *App) connectSocial(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	p, valid := platformParam(w, r)
	if !ok || !valid {
		return
	}
	target, err := a.deps.Social.Begin(r.Context(), identity.UserID, p)
	switch {
	case errors.Is(err, social.ErrNotConfigured):
		writeError(w, http.StatusConflict, "not_configured", "connecting this platform is not available yet")
	case err != nil:
		writeInternal(w, r, err)
	default:
		writeData(w, http.StatusOK, map[string]string{"url": target})
	}
}

// socialCallback is where a platform sends the browser back. It carries no
// session, so it finishes nothing itself: it hands the platform's answer to a
// signed-in page of the app, which sends it to completeSocial. That way only
// the person who started the sign-in, in a browser where they are signed in,
// can finish it. Every outcome is a redirect into the app.
func (a *App) socialCallback(w http.ResponseWriter, r *http.Request) {
	p, valid := platformParam(w, r)
	if !valid {
		return
	}
	q := r.URL.Query()
	switch {
	case q.Get("error") != "":
		a.connectionsOutcome(w, r, p, "denied")
	case q.Get("code") == "" || q.Get("state") == "":
		a.connectionsOutcome(w, r, p, "failed")
	default:
		finish := url.Values{"platform": {string(p)}, "code": {q.Get("code")}, "state": {q.Get("state")}}
		w.Header().Set("Referrer-Policy", "no-referrer")
		http.Redirect(w, r, a.deps.AppURL+"/dashboard/settings/connections/finish?"+finish.Encode(), http.StatusFound)
	}
}

func (a *App) connectionsOutcome(w http.ResponseWriter, r *http.Request, p social.Platform, outcome string) {
	dest := url.Values{"platform": {string(p)}, "status": {outcome}}
	http.Redirect(w, r, a.deps.AppURL+"/dashboard/settings/connections?"+dest.Encode(), http.StatusFound)
}

type completeSocialRequest struct {
	Code  string `json:"code"`
	State string `json:"state"`
}

// completeSocial finishes a sign-in for the signed-in person. A state that
// someone else started is refused, so a sign-in link sent to a victim cannot
// attach the victim's channel to the sender's account.
func (a *App) completeSocial(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	p, valid := platformParam(w, r)
	if !ok || !valid {
		return
	}
	var req completeSocialRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Code == "" || req.State == "" || len(req.Code) > 2048 || len(req.State) > 256 {
		writeError(w, http.StatusBadRequest, "invalid_request", "that sign-in did not finish; start it again")
		return
	}
	err := a.deps.Social.Complete(r.Context(), identity.UserID, p, req.Code, req.State)
	switch {
	case errors.Is(err, social.ErrBadState):
		writeError(w, http.StatusBadRequest, "invalid_request", "that sign-in did not finish; start it again")
	case errors.Is(err, social.ErrNotConfigured):
		writeError(w, http.StatusConflict, "not_configured", "connecting this platform is not available yet")
	case err != nil:
		slog.Warn("social sign-in failed", "platform", p, "error", err)
		writeError(w, http.StatusBadGateway, "provider_failed", "that sign-in did not finish; start it again")
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}

func (a *App) disconnectSocial(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	p, valid := platformParam(w, r)
	if !ok || !valid {
		return
	}
	err := a.deps.Social.Disconnect(r.Context(), identity.UserID, p)
	switch {
	case errors.Is(err, social.ErrNotConnected):
		writeError(w, http.StatusNotFound, "not_found", "that account is not connected")
	case err != nil:
		writeInternal(w, r, err)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}
