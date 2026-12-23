package httpserver

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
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
	writeError(w, http.StatusInternalServerError, "internal_error", "we could not finish that just now; try again in a moment")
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
	writeError(w, http.StatusUnauthorized, "unauthorized", "sign in again to continue")
}

// refusal is what our own code said about a refused request, without the
// internal label in front of it ("invalid discovery request: "). A bare label
// says nothing useful, so it becomes a plain ask to check the input.
func refusal(err, label error) string {
	text := err.Error()
	if text == label.Error() {
		return "check what you entered and try again"
	}
	return strings.TrimPrefix(text, label.Error()+": ")
}

// plain is the last part of an error our own checks wrote, without the labels
// wrapping put in front ("invalid long video: "). Only for errors that a
// handler already knows came from checking what was sent, never for a database
// or provider error.
func plain(err error) string {
	text := err.Error()
	if i := strings.LastIndex(text, ": "); i >= 0 {
		text = text[i+2:]
	}
	return text
}
