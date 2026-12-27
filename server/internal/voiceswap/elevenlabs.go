// Package voiceswap puts a person's own voice on a finished clip. The video
// model speaks the words in a voice of its own and moves the lips to it. That
// sound is sent to ElevenLabs, which says the same words with the same timing
// in the person's cloned voice, and the result is laid back under the picture.
// The lips still match, because the timing never changed.
package voiceswap

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
)

const (
	defaultBase = "https://api.elevenlabs.io"
	// changerModel is named on every request: left out, ElevenLabs falls back
	// to an older English-only model.
	changerModel = "eleven_voice_changer_v2"
	// ownAccent keeps the accent of the person's recording. At 0 the accent of
	// the voice being replaced, the video model's, is the one that is kept.
	ownAccent = "1"
	maxReply  = 32 << 20
)

// Client talks to ElevenLabs. The key is read on every call, so one an admin
// pastes in works without a restart.
type Client struct {
	Key     provider.KeyFunc
	BaseURL string
	HTTP    *http.Client
}

func (c Client) base() string {
	if c.BaseURL != "" {
		return c.BaseURL
	}
	return defaultBase
}

func (c Client) client() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return &http.Client{Timeout: 2 * time.Minute}
}

// On says whether a key is saved. Without one nothing is swapped.
func (c Client) On(ctx context.Context) bool {
	if c.Key == nil {
		return false
	}
	key, err := c.Key(ctx)
	return err == nil && key != ""
}

func (c Client) send(ctx context.Context, method, path string, body io.Reader, contentType string) ([]byte, error) {
	key, err := c.Key(ctx)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, method, c.base()+path, body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("xi-api-key", key)
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	res, err := c.client().Do(req)
	if err != nil {
		return nil, fmt.Errorf("voiceswap: request failed")
	}
	defer res.Body.Close()
	data, err := io.ReadAll(io.LimitReader(res.Body, maxReply))
	if err != nil {
		return nil, err
	}
	if res.StatusCode < 200 || res.StatusCode > 299 {
		return nil, fmt.Errorf("voiceswap: %s %s answered %d", method, path, res.StatusCode)
	}
	return data, nil
}

func form(fields map[string]string, fileField, fileName string, file []byte) (*bytes.Buffer, string, error) {
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	for name, value := range fields {
		if err := w.WriteField(name, value); err != nil {
			return nil, "", err
		}
	}
	part, err := w.CreateFormFile(fileField, fileName)
	if err != nil {
		return nil, "", err
	}
	if _, err := part.Write(file); err != nil {
		return nil, "", err
	}
	if err := w.Close(); err != nil {
		return nil, "", err
	}
	return &buf, w.FormDataContentType(), nil
}

// Voice returns the cloned voice saved under name, making it from sample the
// first time. Asking again for the same name finds the first clone, so one
// person's recording is cloned once and not once a clip.
func (c Client) Voice(ctx context.Context, name string, sample func() ([]byte, error)) (string, error) {
	found, err := c.send(ctx, http.MethodGet, "/v2/voices?page_size=100&search="+url.QueryEscape(name), nil, "")
	if err != nil {
		return "", err
	}
	var list struct {
		Voices []struct {
			ID   string `json:"voice_id"`
			Name string `json:"name"`
		} `json:"voices"`
	}
	if err := json.Unmarshal(found, &list); err != nil {
		return "", fmt.Errorf("voiceswap: the list of voices could not be read")
	}
	for _, v := range list.Voices {
		if v.Name == name && v.ID != "" {
			return v.ID, nil
		}
	}
	recording, err := sample()
	if err != nil {
		return "", err
	}
	body, contentType, err := form(map[string]string{"name": name}, "files", "voice.wav", recording)
	if err != nil {
		return "", err
	}
	made, err := c.send(ctx, http.MethodPost, "/v1/voices/add", body, contentType)
	if err != nil {
		return "", err
	}
	var voice struct {
		ID string `json:"voice_id"`
	}
	if err := json.Unmarshal(made, &voice); err != nil || voice.ID == "" {
		return "", fmt.Errorf("voiceswap: the new voice has no id")
	}
	return voice.ID, nil
}

// Convert says the words heard in sound again in the given voice, with the
// same timing, and returns the new sound as MP3.
func (c Client) Convert(ctx context.Context, voiceID string, sound []byte) ([]byte, error) {
	body, contentType, err := form(map[string]string{"model_id": changerModel, "accent_strength": ownAccent}, "audio", "clip.wav", sound)
	if err != nil {
		return nil, err
	}
	out, err := c.send(ctx, http.MethodPost, "/v1/voice-changer/"+url.PathEscape(voiceID)+"?output_format=mp3_44100_128", body, contentType)
	if err != nil {
		return nil, err
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("voiceswap: no sound came back")
	}
	return out, nil
}
