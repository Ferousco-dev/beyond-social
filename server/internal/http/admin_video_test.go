package httpserver

import (
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
)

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
	if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, `{"hero_photos":true,"lip_sync":"omnihuman-2-0","voice_model":"v4"}`); res.Code != http.StatusOK {
		t.Fatalf("save: %d %s", res.Code, res.Body)
	}
	if LipSync(settings)(t.Context()) != "omnihuman-2-0" || VoiceModel(settings)(t.Context()) != "v4" {
		t.Fatalf("saved choices are used: %v", settings.values)
	}
	for _, body := range []string{`{"lip_sync":"sora-lips"}`, `{"voice_model":"v9"}`} {
		if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, body); res.Code != http.StatusBadRequest {
			t.Fatalf("%s: %d", body, res.Code)
		}
	}
	if res := send(h, http.MethodPut, "/api/v1/admin/video-settings", h.token(t, alice), `{"lip_sync":"omnihuman-1-5"}`); res.Code == http.StatusOK || settings.values[LipSyncKey] != "omnihuman-2-0" {
		t.Fatal("only an admin changes it")
	}
}

func TestOnlyASeedanceModelIsEverReadFromTheSavedSetting(t *testing.T) {
	settings := &memEmail{values: map[string]string{}}
	engine := VideoEngine(settings)
	if got := engine(t.Context()); got != generate.EngineSeedance2 {
		t.Fatalf("nothing saved is Seedance 2.0, got %q", got)
	}
	for _, retired := range []string{generate.EngineKling3, generate.EngineKling4, generate.EngineHappyWan, generate.EngineAuto, "sora-9"} {
		settings.values[VideoEngineKey] = retired
		if got := engine(t.Context()); got != generate.EngineSeedance2 {
			t.Fatalf("a saved %q made clips with %q: only Seedance takes a photo as a guide", retired, got)
		}
	}
	settings.values[VideoEngineKey] = generate.EngineSeedance
	if got := engine(t.Context()); got != generate.EngineSeedance {
		t.Fatalf("another Seedance model set in the database is used, got %q", got)
	}
}

func TestTheAdminPageCannotChooseTheVideoModel(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	settings := &memEmail{values: map[string]string{VideoEngineKey: generate.EngineSeedance2}}
	h.deps.EmailSettings = settings
	h.rebuild()
	h.profiles.rows[bob] = accounts.Profile{ID: bob, Role: accounts.RoleAdmin}
	adm := h.token(t, bob)
	if res := send(h, http.MethodGet, "/api/v1/admin/video-settings", adm, ""); res.Code != http.StatusOK || strings.Contains(res.Body.String(), "engine") {
		t.Fatalf("the model is not offered to the admin page: %d %s", res.Code, res.Body)
	}
	send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, `{"engine":"kling-4.0","auto_engines":["kling-3.0","happywan"],"hero_photos":true}`)
	send(h, http.MethodPut, "/api/v1/admin/video-settings", adm, `{"hero_photos":false}`)
	if got := settings.values[VideoEngineKey]; got != generate.EngineSeedance2 {
		t.Fatalf("saving the page changed the model to %q", got)
	}
	if _, kept := settings.values["video.auto_engines"]; kept {
		t.Fatalf("automatic choice is retired, yet it was saved: %v", settings.values)
	}
}
