package httpserver

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/onboarding"
	"github.com/google/uuid"
)

// Onboarding is the setup before the first video.
type Onboarding interface {
	State(ctx context.Context, userID string) (onboarding.State, error)
	SavePerson(ctx context.Context, userID, name, phone string) error
	SaveIndustry(ctx context.Context, userID, industry string) error
	SaveHome(ctx context.Context, userID, name, about string) error
	AddFile(ctx context.Context, userID string, slot onboarding.Slot, mediaID string, permission bool) error
	AddHomeFiles(ctx context.Context, userID, kind string, mediaIDs []string) error
	NameFile(ctx context.Context, userID, id, name string) error
	Finish(ctx context.Context, userID string) error
}

// setupDone says whether the account has a name and a phone, which everyone
// needs before making videos, admins too.
func setupDone(p accounts.Profile) bool {
	return p.SetupDoneAt != nil
}

// readyToMake guards everything that spends money on a generation: setup must
// be finished and the email proven. It runs after requireActiveAccount.
func (a *App) readyToMake(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		profile, ok := r.Context().Value(activeProfileKey{}).(accounts.Profile)
		switch {
		case !ok:
			writeUnauthorized(w)
		case !setupDone(profile):
			writeError(w, http.StatusForbidden, "setup_unfinished", "finish setting up your account first")
		case profile.EmailVerifiedAt == nil:
			writeError(w, http.StatusForbidden, "email_unverified", "enter the code we sent to your email first")
		default:
			next.ServeHTTP(w, r)
		}
	})
}

func (a *App) onboardingRoutes(mux *http.ServeMux, protected func(http.Handler) http.Handler) {
	if a.deps.Onboarding == nil {
		return
	}
	mux.Handle("GET /api/v1/onboarding", protected(a.setupStep(func(http.ResponseWriter, *http.Request, string) (bool, error) { return true, nil })))
	mux.Handle("PUT /api/v1/onboarding/person", protected(a.setupStep(a.saveSetupPerson)))
	mux.Handle("PUT /api/v1/onboarding/industry", protected(a.setupStep(a.saveSetupIndustry)))
	mux.Handle("PUT /api/v1/onboarding/home", protected(a.setupStep(a.saveSetupHome)))
	mux.Handle("POST /api/v1/onboarding/files", protected(a.setupStep(a.addSetupFile)))
	mux.Handle("POST /api/v1/onboarding/home/files", protected(a.setupStep(a.addSetupHomeFiles)))
	mux.Handle("PUT /api/v1/onboarding/files/{id}/name", protected(a.setupStep(a.nameSetupFile)))
	mux.Handle("POST /api/v1/onboarding/finish", protected(a.setupStep(a.finishSetup)))
}

// setupStep runs one step and answers with the whole setup as it now stands.
// A step returns false when it has already answered a request it could not read.
func (a *App) setupStep(step func(w http.ResponseWriter, r *http.Request, userID string) (bool, error)) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		identity, ok := auth.IdentityFromContext(r.Context())
		if !ok {
			writeUnauthorized(w)
			return
		}
		read, err := step(w, r, identity.UserID)
		if !read {
			return
		}
		if err != nil {
			writeSetupError(w, r, err)
			return
		}
		state, err := a.deps.Onboarding.State(r.Context(), identity.UserID)
		if err != nil {
			writeInternal(w, r, err)
			return
		}
		writeData(w, http.StatusOK, state)
	})
}

func (a *App) saveSetupPerson(w http.ResponseWriter, r *http.Request, userID string) (bool, error) {
	var req struct {
		Name  string `json:"name"`
		Phone string `json:"phone"`
	}
	if !decodeJSON(w, r, &req) {
		return false, nil
	}
	err := a.deps.Onboarding.SavePerson(r.Context(), userID, req.Name, req.Phone)
	a.deps.Accounts.Forget(userID)
	return true, err
}

func (a *App) saveSetupIndustry(w http.ResponseWriter, r *http.Request, userID string) (bool, error) {
	var req struct {
		Industry string `json:"industry"`
	}
	if !decodeJSON(w, r, &req) {
		return false, nil
	}
	err := a.deps.Onboarding.SaveIndustry(r.Context(), userID, req.Industry)
	a.deps.Accounts.Forget(userID)
	return true, err
}

func (a *App) saveSetupHome(w http.ResponseWriter, r *http.Request, userID string) (bool, error) {
	var req struct {
		Name  string `json:"name"`
		About string `json:"about"`
	}
	if !decodeJSON(w, r, &req) {
		return false, nil
	}
	return true, a.deps.Onboarding.SaveHome(r.Context(), userID, req.Name, req.About)
}

func (a *App) addSetupFile(w http.ResponseWriter, r *http.Request, userID string) (bool, error) {
	var req struct {
		Slot       string `json:"slot"`
		MediaID    string `json:"media_id"`
		Permission bool   `json:"permission"`
	}
	if !decodeJSON(w, r, &req) {
		return false, nil
	}
	if uuid.Validate(req.MediaID) != nil {
		return true, assetlib.ErrMediaNotUsable
	}
	return true, a.deps.Onboarding.AddFile(r.Context(), userID, onboarding.Slot(req.Slot), req.MediaID, req.Permission)
}

func (a *App) addSetupHomeFiles(w http.ResponseWriter, r *http.Request, userID string) (bool, error) {
	var req struct {
		Kind     string   `json:"kind"`
		MediaIDs []string `json:"media_ids"`
	}
	if !decodeJSON(w, r, &req) {
		return false, nil
	}
	for _, id := range req.MediaIDs {
		if uuid.Validate(id) != nil {
			return true, assetlib.ErrMediaNotUsable
		}
	}
	return true, a.deps.Onboarding.AddHomeFiles(r.Context(), userID, req.Kind, req.MediaIDs)
}

func (a *App) nameSetupFile(w http.ResponseWriter, r *http.Request, userID string) (bool, error) {
	var req struct {
		Name string `json:"name"`
	}
	if !decodeJSON(w, r, &req) {
		return false, nil
	}
	id := r.PathValue("id")
	if uuid.Validate(id) != nil {
		return true, assetlib.ErrNotFound
	}
	return true, a.deps.Onboarding.NameFile(r.Context(), userID, id, req.Name)
}

func (a *App) finishSetup(_ http.ResponseWriter, r *http.Request, userID string) (bool, error) {
	err := a.deps.Onboarding.Finish(r.Context(), userID)
	a.deps.Accounts.Forget(userID)
	return true, err
}

func writeSetupError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, onboarding.ErrInvalid):
		_, detail, _ := strings.Cut(err.Error(), ": ")
		writeError(w, http.StatusUnprocessableEntity, "invalid_setup", detail)
	case errors.Is(err, onboarding.ErrConsent):
		writeError(w, http.StatusUnprocessableEntity, "permission_needed", "tick the box to say we can use this face and voice")
	case errors.Is(err, onboarding.ErrNoHome):
		writeError(w, http.StatusConflict, "no_home", "name the property first")
	case errors.Is(err, onboarding.ErrUnfinished):
		writeError(w, http.StatusConflict, "setup_unfinished", "something is still missing; check each step and try again")
	case errors.Is(err, assetlib.ErrGroupNameTaken):
		writeError(w, http.StatusConflict, "name_taken", "you already used that name; pick another")
	case errors.Is(err, assetlib.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "we could not find that file; refresh the page and try again")
	case errors.Is(err, assetlib.ErrMediaNotUsable):
		writeError(w, http.StatusUnprocessableEntity, "file_not_usable", "that file cannot be used here; try another one")
	default:
		writeInternal(w, r, err)
	}
}
