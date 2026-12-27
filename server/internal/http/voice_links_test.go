package httpserver

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/Ferousco-dev/beyond-social/server/internal/voicelink"
)

type memVoiceLinks struct {
	mu    sync.Mutex
	links map[string]*voicelink.Link
	hash  map[string]string
}

func (m *memVoiceLinks) Create(_ context.Context, userID string, hash []byte, label string, expires time.Time) (voicelink.Link, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id := "70000000-0000-4000-8000-00000000000" + string(rune('1'+len(m.links)))
	l := &voicelink.Link{ID: id, UserID: userID, Label: label, ExpiresAt: expires}
	m.links[id], m.hash[string(hash)] = l, id
	return *l, nil
}
func (m *memVoiceLinks) CountOpen(context.Context, string, time.Time) (int, error) { return 0, nil }
func (m *memVoiceLinks) Get(_ context.Context, userID, id string) (voicelink.Link, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if l, ok := m.links[id]; ok && l.UserID == userID {
		return *l, nil
	}
	return voicelink.Link{}, voicelink.ErrNotFound
}
func (m *memVoiceLinks) FindOpen(_ context.Context, hash []byte, now time.Time) (voicelink.Link, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if l, ok := m.links[m.hash[string(hash)]]; ok && l.UsedAt == nil && now.Before(l.ExpiresAt) {
		return *l, nil
	}
	return voicelink.Link{}, voicelink.ErrGone
}
func (m *memVoiceLinks) Claim(ctx context.Context, hash []byte, now time.Time) (voicelink.Link, error) {
	l, err := m.FindOpen(ctx, hash, now)
	if err != nil {
		return l, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.links[l.ID].UsedAt = &now
	return *m.links[l.ID], nil
}
func (m *memVoiceLinks) Attach(_ context.Context, id, assetID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.links[id].AssetID = assetID
	return nil
}

type phoneMedia struct{ fakeMedia }

func (phoneMedia) RequestUpload(_ context.Context, user, _, mime string, _ int64) (media.Slot, error) {
	if mime != "audio/wav" {
		return media.Slot{}, media.ErrUnsupported
	}
	return media.Slot{ID: "a0000000-0000-4000-8000-000000000009", Path: user + "/rec.wav", Token: "tok"}, nil
}

func TestPhoneRecordsAVoiceIntoItsOwnersLibraryOnce(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	library := &fakeAssetLibrary{assets: map[string]assetlib.Asset{}}
	h.deps.AssetLibrary, h.deps.Media = library, phoneMedia{}
	h.deps.VoiceLinks = voicelink.NewService(&memVoiceLinks{links: map[string]*voicelink.Link{}, hash: map[string]string{}})
	h.rebuild()
	token := h.token(t, alice)

	if res := send(h, http.MethodPost, "/api/v1/voice-links", "", `{"label":"Ada"}`); res.Code != http.StatusUnauthorized {
		t.Fatalf("making a link needs sign-in: %d", res.Code)
	}
	res := send(h, http.MethodPost, "/api/v1/voice-links", token, `{"label":"Ada, phone"}`)
	if res.Code != http.StatusCreated {
		t.Fatalf("create: %d %s", res.Code, res.Body)
	}
	var made struct {
		Data struct {
			ID     string `json:"id"`
			Secret string `json:"secret"`
		} `json:"data"`
	}
	if err := json.NewDecoder(bytes.NewReader(res.Body.Bytes())).Decode(&made); err != nil || made.Data.Secret == "" {
		t.Fatalf("decode: %v %s", err, res.Body)
	}
	secret := made.Data.Secret

	if res := send(h, http.MethodPost, "/api/v1/voice-capture/open", "", `{"secret":"`+strings.Repeat("A", 43)+`"}`); res.Code != http.StatusGone {
		t.Fatalf("a wrong secret opens nothing: %d", res.Code)
	}
	opened := send(h, http.MethodPost, "/api/v1/voice-capture/open", "", `{"secret":"`+secret+`"}`)
	if opened.Code != http.StatusOK || !strings.Contains(opened.Body.String(), "Ada, phone") || strings.Contains(opened.Body.String(), alice) {
		t.Fatalf("the phone sees the label and not the owner: %d %s", opened.Code, opened.Body)
	}
	if res := send(h, http.MethodPost, "/api/v1/voice-capture/upload", "", `{"secret":"`+secret+`","size_bytes":999999999}`); res.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("too big: %d", res.Code)
	}
	if res := send(h, http.MethodPost, "/api/v1/voice-capture/upload", "", `{"secret":"`+secret+`","size_bytes":5000}`); res.Code != http.StatusCreated {
		t.Fatalf("upload slot: %d %s", res.Code, res.Body)
	}
	finish := `{"secret":"` + secret + `","media_id":"a0000000-0000-4000-8000-000000000009"}`
	if res := send(h, http.MethodPost, "/api/v1/voice-capture/finish", "", finish); res.Code != http.StatusCreated {
		t.Fatalf("finish: %d %s", res.Code, res.Body)
	}
	if res := send(h, http.MethodPost, "/api/v1/voice-capture/finish", "", finish); res.Code != http.StatusGone {
		t.Fatalf("a link records once: %d", res.Code)
	}
	if len(library.assets) != 1 {
		t.Fatalf("one voice was saved: %+v", library.assets)
	}
	for _, a := range library.assets {
		if a.UserID != alice || a.Kind != assetlib.KindVoice || a.Label != "Ada, phone" {
			t.Fatalf("saved for its owner as a voice: %+v", a)
		}
	}
	if res := h.get("/api/v1/voice-links/"+made.Data.ID, token); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"done"`) {
		t.Fatalf("the computer sees it is done: %d %s", res.Code, res.Body)
	}
	if res := h.get("/api/v1/voice-links/"+made.Data.ID, h.token(t, bob)); res.Code != http.StatusNotFound {
		t.Fatalf("another person cannot see it: %d", res.Code)
	}
}

func TestPhoneVoiceIsNumberedWhenTheLabelIsTaken(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	library := &fakeAssetLibrary{assets: map[string]assetlib.Asset{}}
	h.deps.AssetLibrary = library
	asset, err := NewApp(h.deps).fileVoice(t.Context(), alice, "Taken", "a0000000-0000-4000-8000-000000000009")
	if err != nil || asset.Label != "Taken 2" {
		t.Fatalf("numbered: %+v %v", asset, err)
	}
}

func TestTheRecorderIsToldToAskForALongPassageOnlyWhenVoicesAreCloned(t *testing.T) {
	for _, on := range []bool{false, true} {
		h := newHarness(t, &fakeRepo{}, fakePinger{})
		h.deps.LongVoice = func(context.Context) bool { return on }
		h.rebuild()
		me := h.get("/api/v1/me", h.token(t, alice))
		if want := `"long_voice":` + strconv.FormatBool(on); me.Code != http.StatusOK || !strings.Contains(me.Body.String(), want) {
			t.Fatalf("me: %d, want %s in %s", me.Code, want, me.Body)
		}
		if strings.Contains(strings.ToLower(me.Body.String()), "eleven") {
			t.Fatalf("the provider is never named to the browser: %s", me.Body)
		}
	}
}
