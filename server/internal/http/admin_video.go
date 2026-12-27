package httpserver

import (
	"context"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
)

// Video settings. The model that makes clips is not one an admin switches:
// it is Seedance, and only the database row can name another Seedance model.
// Kling takes a single picture and opens the clip on it, so it is retired
// (owner, 27 Dec 2026). Hidden stills start on: they keep the person the same
// across a long video for about $0.20 a video.
const (
	VideoEngineKey = "video.engine"
	HeroPhotosKey  = "video.hero_photos"
	// LipSyncKey and VoiceModelKey choose the models for talking videos, so
	// the lip-sync comparison's winner can be switched on without a release.
	LipSyncKey    = "video.lip_sync"
	VoiceModelKey = "video.voice_model"
)

// LipSync reads the model that makes faces talk; anything unknown is Kling.
func LipSync(settings EmailSettings) func(context.Context) string {
	return func(ctx context.Context) string {
		value, found, err := settings.Get(ctx, LipSyncKey)
		if err != nil || !found || !kietools.ValidLipSync(value) {
			return kietools.LipSyncKling
		}
		return value
	}
}

// VoiceModel reads the ElevenLabs model that speaks; anything unknown is the standard one.
func VoiceModel(settings EmailSettings) func(context.Context) string {
	return func(ctx context.Context) string {
		value, found, err := settings.Get(ctx, VoiceModelKey)
		if err != nil || !found || value != kietools.VoiceV4 {
			return kietools.VoiceStandard
		}
		return value
	}
}

// VideoEngine reads the model new clips are made with. Only a Seedance model
// is ever read from the saved row. Anything else there, an empty value, Kling,
// automatic choice or a name nobody knows, is the default Seedance model: an
// old row once kept every clip on Kling 3.0 after the default had moved on.
func VideoEngine(settings EmailSettings) func(context.Context) string {
	return func(ctx context.Context) string {
		value, found, err := settings.Get(ctx, VideoEngineKey)
		if err != nil || !found || !generate.IsSeedance(value) {
			return generate.DefaultEngine
		}
		return value
	}
}

// HeroPhotosOn reads whether clips are made from hidden stills. They are on
// unless an admin turned them off; a setting that cannot be read keeps them on.
func HeroPhotosOn(settings EmailSettings) func(context.Context) bool {
	return func(ctx context.Context) bool {
		value, found, err := settings.Get(ctx, HeroPhotosKey)
		return err != nil || !found || value != "off"
	}
}

type videoSettings struct {
	HeroPhotos bool   `json:"hero_photos"`
	LipSync    string `json:"lip_sync"`
	VoiceModel string `json:"voice_model"`
}

func (a *App) getVideoSettings(w http.ResponseWriter, r *http.Request) {
	writeData(w, http.StatusOK, videoSettings{
		HeroPhotos: HeroPhotosOn(a.deps.EmailSettings)(r.Context()),
		LipSync:    LipSync(a.deps.EmailSettings)(r.Context()),
		VoiceModel: VoiceModel(a.deps.EmailSettings)(r.Context()),
	})
}

func (a *App) setVideoSettings(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req videoSettings
	if !decodeJSON(w, r, &req) {
		return
	}
	if !kietools.ValidLipSync(req.LipSync) || (req.VoiceModel != kietools.VoiceStandard && req.VoiceModel != kietools.VoiceV4) {
		writeError(w, http.StatusBadRequest, "invalid_request", "choose a lip-sync model and a voice from the list")
		return
	}
	hero := "off"
	if req.HeroPhotos {
		hero = "on"
	}
	for _, saved := range [][2]string{{HeroPhotosKey, hero}, {LipSyncKey, req.LipSync}, {VoiceModelKey, req.VoiceModel}} {
		if err := a.deps.EmailSettings.Set(r.Context(), saved[0], saved[1], identity.UserID); err != nil {
			writeInternal(w, r, err)
			return
		}
	}
	a.audit(r, identity.UserID, "video.settings", "settings", map[string]any{"hero_photos": req.HeroPhotos, "lip_sync": req.LipSync, "voice_model": req.VoiceModel})
	writeData(w, http.StatusOK, req)
}
