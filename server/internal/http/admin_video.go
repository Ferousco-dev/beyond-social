package httpserver

import (
	"context"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
)

// Video settings an admin switches. Kling 4.0 starts off: it costs more than
// Kling 3.0 and has not been tried on a paid run. Hidden stills start on: they
// keep the person the same across a long video and give every clip without a
// picture a real-looking first frame, for about $0.20 a video.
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

// VideoEngine reads the model new clips are made with, Kling 3.0 unless an
// admin chose Kling 4.0. A setting that cannot be read keeps Kling 3.0.
func VideoEngine(settings EmailSettings) func(context.Context) string {
	return func(ctx context.Context) string {
		value, found, err := settings.Get(ctx, VideoEngineKey)
		if err != nil || !found || value != generate.EngineKling4 {
			return generate.EngineKling3
		}
		return generate.EngineKling4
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
	Engine     string `json:"engine"`
	HeroPhotos bool   `json:"hero_photos"`
	LipSync    string `json:"lip_sync"`
	VoiceModel string `json:"voice_model"`
}

func (a *App) getVideoSettings(w http.ResponseWriter, r *http.Request) {
	writeData(w, http.StatusOK, videoSettings{
		Engine:     VideoEngine(a.deps.EmailSettings)(r.Context()),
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
	if req.Engine != generate.EngineKling3 && req.Engine != generate.EngineKling4 {
		writeError(w, http.StatusBadRequest, "invalid_request", "choose Kling 3.0 or Kling 4.0")
		return
	}
	if !kietools.ValidLipSync(req.LipSync) || (req.VoiceModel != kietools.VoiceStandard && req.VoiceModel != kietools.VoiceV4) {
		writeError(w, http.StatusBadRequest, "invalid_request", "choose a lip-sync model and a voice from the list")
		return
	}
	if req.Engine == generate.EngineKling4 && !a.kling4Priced(r.Context()) {
		writeError(w, http.StatusConflict, "price_missing", "set a price for Making a video with Kling 4.0 on this page first")
		return
	}
	hero := "off"
	if req.HeroPhotos {
		hero = "on"
	}
	if err := a.deps.EmailSettings.Set(r.Context(), VideoEngineKey, req.Engine, identity.UserID); err != nil {
		writeInternal(w, r, err)
		return
	}
	for key, value := range map[string]string{HeroPhotosKey: hero, LipSyncKey: req.LipSync, VoiceModelKey: req.VoiceModel} {
		if err := a.deps.EmailSettings.Set(r.Context(), key, value, identity.UserID); err != nil {
			writeInternal(w, r, err)
			return
		}
	}
	a.audit(r, identity.UserID, "video.settings", "settings", map[string]any{"engine": req.Engine, "hero_photos": req.HeroPhotos, "lip_sync": req.LipSync, "voice_model": req.VoiceModel})
	writeData(w, http.StatusOK, req)
}

// kling4Priced says whether Kling 4.0 clips have an enabled price, so turning
// the model on cannot leave every new clip unable to be charged.
func (a *App) kling4Priced(ctx context.Context) bool {
	if a.deps.CreditAdmin == nil {
		return false
	}
	rows, err := a.deps.CreditAdmin.Prices(ctx)
	if err != nil {
		return false
	}
	for _, row := range rows {
		if row.Action == credits.ActionKling4Second {
			return row.Enabled && row.Credits > 0
		}
	}
	return false
}
