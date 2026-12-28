package httpserver

import (
	"context"
	"errors"
	"math"
	"net/http"
	"strconv"

	"github.com/google/uuid"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/autofill"
)

// Autofill writes the video form's answers from one sentence.
type Autofill interface {
	Fill(ctx context.Context, userID, idea string, seconds int, attachments []string, hook string) (autofill.Brief, error)
	Captions(ctx context.Context, about string, platforms []string) (map[string]autofill.Post, error)
}

// autofillsPerHour caps the free form filling, which costs a model call.
const autofillsPerHour = 30

// maxPickedAssets is more files than any one video holds.
const maxPickedAssets = 50

func (a *App) composeBrief(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	if a.deps.Autofill == nil {
		writeError(w, http.StatusNotFound, "not_found", "the form cannot be filled in for you right now; fill it in yourself or try again later")
		return
	}
	var req struct {
		Idea string `json:"idea"`
		// Seconds fixes the length when the person has chosen one; 0 lets the AI choose.
		Seconds int `json:"seconds"`
		// Attachments are ids of pictures or videos the person uploaded for our AI to look at.
		Attachments []string `json:"attachments"`
		// HookKind is how the video opens, one of autofill.HookKinds; empty lets the AI choose.
		HookKind string `json:"hook_kind"`
		// SeriesID makes this the next episode of one of the person's series.
		SeriesID string `json:"series_id"`
		// AssetIDs are the saved files already picked for this video.
		AssetIDs []string `json:"asset_ids"`
	}
	if !decodeJSONLimit(w, r, &req, 16<<10) {
		return
	}
	if len(req.Attachments) > autofill.MaxAttachments {
		writeError(w, http.StatusBadRequest, "invalid_request", "attach up to 3 pictures or videos")
		return
	}
	for _, id := range req.Attachments {
		if _, err := uuid.Parse(id); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_request", "one of the attached files is not one of yours")
			return
		}
	}
	if len(req.AssetIDs) > maxPickedAssets {
		writeError(w, http.StatusBadRequest, "invalid_request", "pick fewer files for this video")
		return
	}
	key := r.Header.Get("Idempotency-Key")
	if len(key) > maxBriefKey {
		writeError(w, http.StatusBadRequest, "invalid_request", "that could not be read; reload the page and try again")
		return
	}
	work := &briefWork{}
	if key != "" {
		claimed, first := a.briefs.claim(identity.UserID, key)
		if !first {
			brief, ok := claimed.wait(r.Context())
			if !ok {
				writeError(w, http.StatusBadGateway, "provider_unavailable", "we could not fill it in right now; you were not charged")
				return
			}
			writeData(w, http.StatusOK, brief)
			return
		}
		work = claimed
		defer a.briefs.finish(identity.UserID, key, work)
	}
	if allowed, wait := a.autofills.allow(identity.UserID); !allowed {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "you have filled the form many times this hour; fill it in yourself or try again later")
		return
	}
	ctx := autofill.WithPicked(withIndustry(r), req.AssetIDs)
	if req.SeriesID != "" {
		episode, found := a.episodeOf(w, r, identity.UserID, req.SeriesID)
		if !found {
			return
		}
		ctx = autofill.AsEpisode(ctx, episode)
	}
	charge, ok := a.reserveFor(w, r, identity.UserID, a.deps.AutofillBiller)
	if !ok {
		return
	}
	brief, err := a.deps.Autofill.Fill(ctx, identity.UserID, req.Idea, req.Seconds, req.Attachments, req.HookKind)
	a.settleFor(r, identity.UserID, a.deps.AutofillBiller, charge, err == nil)
	switch {
	case errors.Is(err, autofill.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", "describe the video in a sentence or two")
	case errors.Is(err, autofill.ErrAttachment):
		writeError(w, http.StatusBadRequest, "invalid_attachment", "one of your files could not be read; remove it or add it again. You were not charged")
	case errors.Is(err, autofill.ErrUnavailable):
		writeError(w, http.StatusBadGateway, "provider_unavailable", "we could not fill it in right now; you were not charged")
	case err != nil:
		writeInternal(w, r, err)
	default:
		work.brief, work.ok = brief, true
		writeData(w, http.StatusOK, brief)
	}
}

// withIndustry has the writers write for the business of whoever is asking.
func withIndustry(r *http.Request) context.Context {
	profile, _ := r.Context().Value(activeProfileKey{}).(accounts.Profile)
	return autofill.WithIndustry(r.Context(), profile.Industry)
}

// composeCaption writes a post caption. It shares the hourly cap with filling the form.
func (a *App) composeCaption(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	if a.deps.Autofill == nil {
		writeError(w, http.StatusNotFound, "not_found", "captions cannot be made right now; try again in a few minutes")
		return
	}
	var req struct {
		About     string   `json:"about"`
		Platforms []string `json:"platforms"`
	}
	if !decodeJSONLimit(w, r, &req, 16<<10) {
		return
	}
	if len(req.Platforms) > 3 {
		writeError(w, http.StatusBadRequest, "invalid_request", "choose up to three platforms")
		return
	}
	if allowed, wait := a.autofills.allow(identity.UserID); !allowed {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "you have asked for this many times this hour; write the caption yourself or try again later")
		return
	}
	charge, ok := a.reserveFor(w, r, identity.UserID, a.deps.CaptionWriteBiller)
	if !ok {
		return
	}
	posts, err := a.deps.Autofill.Captions(withIndustry(r), req.About, req.Platforms)
	a.settleFor(r, identity.UserID, a.deps.CaptionWriteBiller, charge, err == nil)
	switch {
	case errors.Is(err, autofill.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_request", "say what the video is about and choose a platform")
	case errors.Is(err, autofill.ErrUnavailable):
		writeError(w, http.StatusBadGateway, "provider_unavailable", "we could not write a caption right now; you were not charged")
	case err != nil:
		writeInternal(w, r, err)
	default:
		writeData(w, http.StatusOK, map[string]any{"posts": posts})
	}
}
