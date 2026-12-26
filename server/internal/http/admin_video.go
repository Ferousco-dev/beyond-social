package httpserver

import (
	"context"
	"net/http"
	"slices"
	"strings"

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
	// AutoEnginesKey lists the models Gemini may choose from, comma separated,
	// when the engine is set to automatic. Seedance and HappyWan start off.
	AutoEnginesKey = "video.auto_engines"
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

// VideoEngine reads the model new clips are made with, the default unless an
// admin chose another model or automatic choice. A setting that cannot be
// read keeps the default. Kling 3.0 is saved as an empty value, so choosing
// it is not the same as choosing nothing.
func VideoEngine(settings EmailSettings) func(context.Context) string {
	return func(ctx context.Context) string {
		value, found, err := settings.Get(ctx, VideoEngineKey)
		if err != nil || !found || (value != generate.EngineAuto && !generate.KnownEngine(value)) {
			return generate.DefaultEngine
		}
		return value
	}
}

// AutoEngines reads the models Gemini may choose from. A model is offered
// only while it has an enabled price, so switching a price off takes the
// model out of the choice at once.
func AutoEngines(settings EmailSettings, priced func(context.Context, string) bool) func(context.Context) []string {
	return func(ctx context.Context) []string {
		value, found, err := settings.Get(ctx, AutoEnginesKey)
		if err != nil || !found {
			return nil
		}
		var out []string
		for _, engine := range splitEngines(value) {
			if priced(ctx, engine) {
				out = append(out, engine)
			}
		}
		return out
	}
}

func splitEngines(value string) []string {
	var out []string
	for _, part := range strings.Split(value, ",") {
		name := strings.TrimSpace(part)
		if name == "" {
			continue
		}
		if name == "kling-3.0" {
			name = generate.EngineKling3
		}
		if generate.KnownEngine(name) && !slices.Contains(out, name) {
			out = append(out, name)
		}
	}
	return out
}

func joinEngines(engines []string) string {
	names := make([]string, 0, len(engines))
	for _, e := range engines {
		if e == generate.EngineKling3 {
			e = "kling-3.0"
		}
		names = append(names, e)
	}
	return strings.Join(names, ",")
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
	Engine      string   `json:"engine"`
	AutoEngines []string `json:"auto_engines"`
	HeroPhotos  bool     `json:"hero_photos"`
	LipSync     string   `json:"lip_sync"`
	VoiceModel  string   `json:"voice_model"`
}

func (a *App) getVideoSettings(w http.ResponseWriter, r *http.Request) {
	writeData(w, http.StatusOK, videoSettings{
		Engine:      VideoEngine(a.deps.EmailSettings)(r.Context()),
		AutoEngines: engineNames(a.savedAutoEngines(r.Context())),
		HeroPhotos:  HeroPhotosOn(a.deps.EmailSettings)(r.Context()),
		LipSync:     LipSync(a.deps.EmailSettings)(r.Context()),
		VoiceModel:  VoiceModel(a.deps.EmailSettings)(r.Context()),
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
	if req.Engine != generate.EngineAuto && !generate.KnownEngine(req.Engine) {
		writeError(w, http.StatusBadRequest, "invalid_request", "choose a video model from the list")
		return
	}
	auto := splitEngines(joinEngines(req.AutoEngines))
	if len(auto) != len(req.AutoEngines) {
		writeError(w, http.StatusBadRequest, "invalid_request", "choose the automatic models from the list")
		return
	}
	if req.Engine == generate.EngineAuto && len(auto) < 2 {
		writeError(w, http.StatusBadRequest, "invalid_request", "switch on at least two models for automatic choice")
		return
	}
	if !kietools.ValidLipSync(req.LipSync) || (req.VoiceModel != kietools.VoiceStandard && req.VoiceModel != kietools.VoiceV4) {
		writeError(w, http.StatusBadRequest, "invalid_request", "choose a lip-sync model and a voice from the list")
		return
	}
	for _, engine := range append([]string{req.Engine}, auto...) {
		if engine != generate.EngineAuto && !a.enginePriced(r.Context(), engine) {
			writeError(w, http.StatusConflict, "price_missing", "set a price for "+engineLabel(engine)+" on the pricing page first")
			return
		}
	}
	hero := "off"
	if req.HeroPhotos {
		hero = "on"
	}
	if err := a.deps.EmailSettings.Set(r.Context(), VideoEngineKey, req.Engine, identity.UserID); err != nil {
		writeInternal(w, r, err)
		return
	}
	for key, value := range map[string]string{AutoEnginesKey: joinEngines(auto), HeroPhotosKey: hero, LipSyncKey: req.LipSync, VoiceModelKey: req.VoiceModel} {
		if err := a.deps.EmailSettings.Set(r.Context(), key, value, identity.UserID); err != nil {
			writeInternal(w, r, err)
			return
		}
	}
	a.audit(r, identity.UserID, "video.settings", "settings", map[string]any{"engine": req.Engine, "auto_engines": auto, "hero_photos": req.HeroPhotos, "lip_sync": req.LipSync, "voice_model": req.VoiceModel})
	writeData(w, http.StatusOK, req)
}

// enginePriced says whether a model's clips have an enabled price, so turning
// a model on cannot leave new clips unable to be charged. Kling 3.0 is always priced.
func (a *App) enginePriced(ctx context.Context, engine string) bool {
	action := credits.EngineAction(engine)
	if action == "" {
		return true
	}
	if a.deps.CreditAdmin == nil {
		return false
	}
	rows, err := a.deps.CreditAdmin.Prices(ctx)
	if err != nil {
		return false
	}
	for _, row := range rows {
		if row.Action == action {
			return row.Enabled && row.Credits > 0
		}
	}
	return false
}

func (a *App) savedAutoEngines(ctx context.Context) []string {
	value, found, err := a.deps.EmailSettings.Get(ctx, AutoEnginesKey)
	if err != nil || !found {
		return []string{}
	}
	out := splitEngines(value)
	if out == nil {
		return []string{}
	}
	return out
}

func engineLabel(engine string) string {
	switch engine {
	case generate.EngineKling4:
		return "Kling 4.0"
	case generate.EngineSeedance:
		return "Seedance 2.5"
	case generate.EngineSeedance2:
		return "Seedance 2.0"
	case generate.EngineSeedance2Fast:
		return "Seedance 2.0 Fast"
	case generate.EngineSeedance2Mini:
		return "Seedance 2.0 Mini"
	case generate.EngineHappyWan:
		return "HappyWan"
	}
	return "Kling 3.0"
}

// engineNames are the models as the admin page names them, Kling 3.0 included.
func engineNames(engines []string) []string {
	if len(engines) == 0 {
		return []string{}
	}
	return strings.Split(joinEngines(engines), ",")
}
