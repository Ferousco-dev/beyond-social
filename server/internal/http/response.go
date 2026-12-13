package httpserver

import (
	"encoding/json"
	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
	"log/slog"
	"net/http"
	"time"
)

type errorBody struct {
	Error apiError `json:"error"`
}

type apiError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	// ResetsAt says when a usage limit refills, for the errors that are one.
	ResetsAt *time.Time `json:"resets_at,omitempty"`
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(payload); err != nil {
		slog.Warn("write response", "error", err)
	}
}

func writeData(w http.ResponseWriter, status int, data any) {
	writeJSON(w, status, map[string]any{"data": data})
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, errorBody{Error: apiError{Code: code, Message: message}})
}

// writeInternal logs the real cause and gives the client nothing to work with.
func writeInternal(w http.ResponseWriter, r *http.Request, err error) {
	slog.Error("request failed", "method", r.Method, "path", r.URL.Path, "error", err)
	noteCrash(r, err.Error())
	writeError(w, http.StatusInternalServerError, "internal_error", provider.UserMessage)
}

// writeUnavailable is for a provider that could not do the work: the person
// gets message, and the real cause goes to the log and the admin alerts.
func writeUnavailable(w http.ResponseWriter, r *http.Request, err error, message string) {
	slog.Warn("provider could not do the work", "method", r.Method, "path", r.URL.Path, "error", err)
	noteCrash(r, err.Error())
	writeError(w, http.StatusBadGateway, "provider_unavailable", message)
}

func writeUnauthorized(w http.ResponseWriter) {
	w.Header().Set("WWW-Authenticate", `Bearer realm="beyond-social"`)
	writeError(w, http.StatusUnauthorized, "unauthorized", "a valid access token is required")
}
