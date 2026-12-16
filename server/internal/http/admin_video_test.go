package httpserver

import (
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
)

func TestKling4CannotBeTurnedOnWithoutItsPriceAndStaysHiddenWhileOff(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	settings := &memEmail{values: map[string]string{}}
	prices := &fakeCreditAdmin{rows: []credits.PriceRow{{Action: "video_generate_second", Unit: "second", Credits: 6, Enabled: true}}}
	h.deps.EmailSettings, h.deps.CreditAdmin = settings, prices
	h.rebuild()
	h.profiles.rows[bob] = accounts.Profile{ID: bob, Role: accounts.RoleAdmin}
	adm := h.token(t, bob)

	if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, `{"engine":"kling-4.0","hero_photos":false}`); res.Code != http.StatusConflict || settings.values[VideoEngineKey] != "" {
		t.Fatalf("no Kling 4.0 price, so it cannot be turned on: %d %v", res.Code, settings.values)
	}

	prices.rows = append(prices.rows, credits.PriceRow{Action: credits.ActionKling4Second, Unit: "second", Credits: 13, Enabled: true})
	if res := send(h, http.MethodGet, "/api/v1/credits/prices", h.token(t, alice), ""); strings.Contains(res.Body.String(), credits.ActionKling4Second) {
		t.Fatalf("customers do not see a model that is off: %s", res.Body)
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, `{"engine":"kling-4.0","hero_photos":true}`); res.Code != http.StatusOK {
		t.Fatalf("priced, so it turns on: %d %s", res.Code, res.Body)
	}
	if settings.values[VideoEngineKey] != "kling-4.0" || settings.values[HeroPhotosKey] != "on" {
		t.Fatalf("saved: %v", settings.values)
	}
	if res := send(h, http.MethodGet, "/api/v1/credits/prices", h.token(t, alice), ""); !strings.Contains(res.Body.String(), credits.ActionKling4Second) {
		t.Fatalf("once on, its price is shown: %s", res.Body)
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", h.token(t, alice), `{"engine":"","hero_photos":false}`); res.Code == http.StatusOK || settings.values[VideoEngineKey] != "kling-4.0" {
		t.Fatalf("only an admin switches models: %d", res.Code)
	}
}

func TestHiddenStillsAreOnUntilAnAdminTurnsThemOff(t *testing.T) {
	settings := &memEmail{values: map[string]string{}}
	on := HeroPhotosOn(settings)
	if !on(t.Context()) {
		t.Fatal("hidden stills start on")
	}
	settings.values[HeroPhotosKey] = "off"
	if on(t.Context()) {
		t.Fatal("an admin can turn them off")
	}
	settings.values[HeroPhotosKey] = "on"
	if !on(t.Context()) {
		t.Fatal("and on again")
	}
}

func TestAnAdminChoosesTheLipSyncAndVoiceFromTheListOnly(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	settings := &memEmail{values: map[string]string{}}
	h.deps.EmailSettings = settings
	h.rebuild()
	h.profiles.rows[bob] = accounts.Profile{ID: bob, Role: accounts.RoleAdmin}
	adm := h.token(t, bob)
	if LipSync(settings)(t.Context()) != "" || VoiceModel(settings)(t.Context()) != "" {
		t.Fatal("Kling and the standard voice until an admin chooses")
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, `{"engine":"","hero_photos":true,"lip_sync":"omnihuman-2-0","voice_model":"v4"}`); res.Code != http.StatusOK {
		t.Fatalf("save: %d %s", res.Code, res.Body)
	}
	if LipSync(settings)(t.Context()) != "omnihuman-2-0" || VoiceModel(settings)(t.Context()) != "v4" {
		t.Fatalf("saved choices are used: %v", settings.values)
	}
	for _, body := range []string{`{"engine":"","lip_sync":"sora-lips"}`, `{"engine":"","voice_model":"v9"}`} {
		if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, body); res.Code != http.StatusBadRequest {
			t.Fatalf("%s: %d", body, res.Code)
		}
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", h.token(t, alice), `{"engine":"","lip_sync":"omnihuman-1-5"}`); res.Code == http.StatusOK || settings.values[LipSyncKey] != "omnihuman-2-0" {
		t.Fatal("only an admin changes it")
	}
}
