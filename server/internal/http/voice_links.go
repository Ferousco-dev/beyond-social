package httpserver

import (
	"context"
	"errors"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/voicelink"
	"github.com/google/uuid"
)

// VoiceLinks makes and spends the phone recording links behind a QR code.
type VoiceLinks interface {
	Create(ctx context.Context, userID, label string) (voicelink.Link, string, error)
	Get(ctx context.Context, userID, id string) (voicelink.Link, error)
	Open(ctx context.Context, secret string) (voicelink.Link, error)
	Claim(ctx context.Context, secret string) (voicelink.Link, error)
	Attach(ctx context.Context, id, assetID string) error
}

// maxPhoneVoiceBytes matches the server's limit for sound files.
const maxPhoneVoiceBytes = 25 << 20

const linkGone = "this recording link has expired or was already used; make a new QR code on your computer"

func (a *App) createVoiceLink(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req struct {
		Label string `json:"label"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	link, secret, err := a.deps.VoiceLinks.Create(r.Context(), identity.UserID, req.Label)
	switch {
	case errors.Is(err, voicelink.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", "give the voice a label of up to 60 characters")
	case errors.Is(err, voicelink.ErrTooMany):
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "you have several QR codes open; use one or wait ten minutes")
	case err != nil:
		writeInternal(w, r, err)
	default:
		writeData(w, http.StatusCreated, map[string]any{"id": link.ID, "secret": secret, "expires_at": link.ExpiresAt})
	}
}

func (a *App) getVoiceLink(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	id := r.PathValue("id")
	if _, err := uuid.Parse(id); err != nil {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that voice link; it may have been deleted, so refresh the page")
		return
	}
	link, err := a.deps.VoiceLinks.Get(r.Context(), identity.UserID, id)
	if errors.Is(err, voicelink.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that voice link; it may have been deleted, so refresh the page")
		return
	}
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"state": link.State(time.Now()), "label": link.Label, "expires_at": link.ExpiresAt, "asset_id": link.AssetID})
}

// openPhoneLink reads the secret from the body, finds its live link and spends
// one of the owner's requests, so a phone cannot flood the owner's account.
func (a *App) openPhoneLink(w http.ResponseWriter, r *http.Request, secret string) (voicelink.Link, bool) {
	link, err := a.deps.VoiceLinks.Open(r.Context(), secret)
	if errors.Is(err, voicelink.ErrGone) {
		writeError(w, http.StatusGone, "link_gone", linkGone)
		return voicelink.Link{}, false
	}
	if err != nil {
		writeInternal(w, r, err)
		return voicelink.Link{}, false
	}
	if allowed, wait := a.limits.allow(link.UserID); !allowed {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "too many tries; wait a moment and try again")
		return voicelink.Link{}, false
	}
	return link, true
}

// phoneOpen tells the phone page which voice it is recording, and nothing about who owns it.
func (a *App) phoneOpen(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Secret string `json:"secret"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	link, ok := a.openPhoneLink(w, r, req.Secret)
	if !ok {
		return
	}
	writeData(w, http.StatusOK, map[string]any{"label": link.Label, "expires_at": link.ExpiresAt, "long_voice": a.longVoice(r.Context())})
}

// phoneUpload gives the phone an upload slot in the owner's storage, for one WAV recording.
func (a *App) phoneUpload(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Secret string `json:"secret"`
		Size   int64  `json:"size_bytes"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	link, ok := a.openPhoneLink(w, r, req.Secret)
	if !ok {
		return
	}
	if req.Size <= 0 || req.Size > maxPhoneVoiceBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "media_too_large", "that recording is too long; keep it under four minutes")
		return
	}
	slot, err := a.deps.Media.RequestUpload(r.Context(), link.UserID, "Phone recording.wav", "audio/wav", req.Size)
	if err != nil {
		a.mediaError(w, r, err)
		return
	}
	writeData(w, http.StatusCreated, slot)
}

// phoneFinish spends the link and files the recording as a voice. The upload is
// checked before the link is spent, so a failed upload can be tried again.
func (a *App) phoneFinish(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Secret  string `json:"secret"`
		MediaID string `json:"media_id"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	if _, err := uuid.Parse(req.MediaID); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "we could not find that; refresh the page and try again")
		return
	}
	link, ok := a.openPhoneLink(w, r, req.Secret)
	if !ok {
		return
	}
	if _, err := a.deps.Media.Confirm(r.Context(), link.UserID, req.MediaID); err != nil {
		a.mediaError(w, r, err)
		return
	}
	claimed, err := a.deps.VoiceLinks.Claim(r.Context(), req.Secret)
	if errors.Is(err, voicelink.ErrGone) {
		writeError(w, http.StatusGone, "link_gone", linkGone)
		return
	}
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	asset, err := a.fileVoice(r.Context(), claimed.UserID, claimed.Label, req.MediaID)
	if err != nil {
		writeLibraryAssetError(w, r, err)
		return
	}
	if err := a.deps.VoiceLinks.Attach(context.WithoutCancel(r.Context()), claimed.ID, asset.ID); err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusCreated, map[string]any{"label": asset.Label})
}

// fileVoice saves the recording under its label, numbering it when the owner already has a voice of that name.
func (a *App) fileVoice(ctx context.Context, userID, label, mediaID string) (assetlib.Asset, error) {
	name := label
	for n := 2; ; n++ {
		asset, err := a.deps.AssetLibrary.Create(ctx, userID, assetlib.KindVoice, name, mediaID)
		if !errors.Is(err, assetlib.ErrLabelTaken) || n > 9 {
			return asset, err
		}
		suffix := fmt.Sprintf(" %d", n)
		runes := []rune(label)
		if len(runes)+len(suffix) > 60 {
			runes = runes[:60-len(suffix)]
		}
		name = string(runes) + suffix
	}
}
