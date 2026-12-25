package httpserver

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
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

func TestSeedanceIsTheModelUntilAnAdminPicksAnother(t *testing.T) {
	settings := &memEmail{values: map[string]string{}}
	engine := VideoEngine(settings)
	if got := engine(t.Context()); got != generate.EngineSeedance2 {
		t.Fatalf("nothing picked is Seedance 2.0, got %q", got)
	}
	settings.values[VideoEngineKey] = generate.EngineKling3
	if got := engine(t.Context()); got != generate.EngineKling3 {
		t.Fatalf("an admin can still pick Kling 3.0, got %q", got)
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

func TestAutomaticChoiceNeedsTwoPricedModelsAndDropsOneWhosePriceIsOff(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	settings := &memEmail{values: map[string]string{}}
	prices := &fakeCreditAdmin{rows: []credits.PriceRow{
		{Action: "video_generate_second", Unit: "second", Credits: 6, Enabled: true},
		{Action: credits.ActionSeedanceSecond, Unit: "second", Credits: 0, Enabled: false},
		{Action: credits.ActionHappyWanSecond, Unit: "second", Credits: 20, Enabled: true},
	}}
	h.deps.EmailSettings, h.deps.CreditAdmin = settings, prices
	h.rebuild()
	h.profiles.rows[bob] = accounts.Profile{ID: bob, Role: accounts.RoleAdmin}
	adm := h.token(t, bob)
	put := func(body string) int {
		return send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, body).Code
	}

	if code := put(`{"engine":"auto","auto_engines":["happywan"]}`); code != http.StatusBadRequest {
		t.Fatalf("one model is not a choice: %d", code)
	}
	if code := put(`{"engine":"auto","auto_engines":["kling-3.0","sora-9"]}`); code != http.StatusBadRequest {
		t.Fatalf("an unknown model is refused: %d", code)
	}
	if code := put(`{"engine":"auto","auto_engines":["kling-3.0","seedance-2.5"]}`); code != http.StatusConflict || settings.values[VideoEngineKey] != "" {
		t.Fatalf("Seedance has no price yet, so it cannot be switched on: %d %v", code, settings.values)
	}
	if code := put(`{"engine":"auto","auto_engines":["kling-3.0","happywan"]}`); code != http.StatusOK {
		t.Fatalf("two priced models: %d", code)
	}
	if settings.values[VideoEngineKey] != "auto" || settings.values[AutoEnginesKey] != "kling-3.0,happywan" {
		t.Fatalf("saved: %v", settings.values)
	}
	if res := send(h, http.MethodGet, "/api/v1/credits/prices", h.token(t, alice), ""); !strings.Contains(res.Body.String(), credits.ActionHappyWanSecond) {
		t.Fatalf("a model Gemini may choose shows its price: %s", res.Body)
	}

	priced := func(_ context.Context, engine string) bool {
		return NewApp(h.deps).enginePriced(t.Context(), engine)
	}
	if got := AutoEngines(settings, priced)(t.Context()); len(got) != 2 {
		t.Fatalf("both are offered while priced: %v", got)
	}
	prices.rows[2].Enabled = false
	if got := AutoEngines(settings, priced)(t.Context()); len(got) != 1 || got[0] != "" {
		t.Fatalf("switching HappyWan's price off takes it out of the choice at once: %v", got)
	}
}
