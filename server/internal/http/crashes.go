package httpserver

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"sync"

	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
)

// Page errors one person may report an hour, and all people together. A page
// that crashes in a loop, or a script, cannot flood the alert list or the inbox.
const (
	pageErrorsPerPersonHour = 20
	pageErrorsPerHour       = 300
	everyone                = "everyone"
)

// crashNote is filled in by whoever writes a 500, so the report says what
// failed and on which route instead of only that something did.
type crashNote struct {
	mu      sync.Mutex
	message string
	where   string
	userID  string
}

type crashNoteKey struct{}

// noteCrash keeps the first cause of a 500 for the crash report.
func noteCrash(r *http.Request, message string) {
	note, ok := r.Context().Value(crashNoteKey{}).(*crashNote)
	if !ok {
		return
	}
	note.mu.Lock()
	defer note.mu.Unlock()
	if note.message != "" {
		return
	}
	note.message = message
	if r.Pattern != "" {
		note.where = r.Pattern
	}
	if identity, ok := auth.IdentityFromContext(r.Context()); ok {
		note.userID = identity.UserID
	}
}

// withCrashReports raises an alert for every request that ends in a 500, or
// whose handler noted a cause, one alert per route, counted up on repeats.
func (a *App) withCrashReports(next http.Handler) http.Handler {
	if a.deps.Alerts == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		note := &crashNote{}
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), crashNoteKey{}, note)))
		note.mu.Lock()
		noted := note.message != ""
		note.mu.Unlock()
		if rec.status != http.StatusInternalServerError && !noted {
			return
		}
		if errors.Is(r.Context().Err(), context.Canceled) {
			return
		}
		note.mu.Lock()
		crash := alerts.Crash{Kind: alerts.KindServerError, Where: note.where, Message: note.message, UserID: note.userID}
		note.mu.Unlock()
		if crash.Where == "" {
			crash.Where = r.Method + " " + alerts.PlaceOf(r.URL.Path)
		}
		go a.deps.Alerts.Crash(context.WithoutCancel(r.Context()), crash)
	})
}

// reportPageError takes a page's error screen to the alert list. The cause is
// trimmed and the page reduced to its route, so no ids or queries are stored.
func (a *App) reportPageError(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		Page    string `json:"page"`
		Message string `json:"message"`
		Digest  string `json:"digest"`
	}
	if !decodeJSONLimit(w, r, &req, 4<<10) {
		return
	}
	if !strings.HasPrefix(req.Page, "/") {
		writeError(w, http.StatusBadRequest, "invalid_request", "that page address is not valid")
		return
	}
	if mine, _ := a.pageErrors.allow(identity.UserID); !mine {
		w.WriteHeader(http.StatusAccepted)
		return
	}
	if all, _ := a.allPageErrors.allow(everyone); !all {
		w.WriteHeader(http.StatusAccepted)
		return
	}
	message := strings.TrimSpace(req.Message)
	if digest := strings.TrimSpace(req.Digest); digest != "" {
		message += " (ref " + digest + ")"
	}
	a.deps.Alerts.Crash(r.Context(), alerts.Crash{
		Kind: alerts.KindPageError, Where: alerts.PlaceOf(req.Page), Message: message, UserID: identity.UserID,
	})
	w.WriteHeader(http.StatusAccepted)
}
