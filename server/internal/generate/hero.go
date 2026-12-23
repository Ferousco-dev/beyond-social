package generate

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
)

// HeroMaker draws the pictures a clip follows for one look, the same for
// every clip that asks for it, and returns where KIE keeps them. An empty
// sheet means none is made.
type HeroMaker interface {
	Sheet(ctx context.Context, userID, look, aspectRatio string, withPortrait bool) (Sheet, error)
}

// Sheet is who is on camera and where: a photo of the scene, and a close-up of
// the same person drawn from it. Kling needs two or more pictures to keep a
// person the same, so a sheet without a portrait is only a first frame.
type Sheet struct {
	Scene    string
	Portrait string
}

// StillCheck looks at a drawn still before any video is made from it and says
// whether it passes for a real photo. An error passes the still.
type StillCheck func(ctx context.Context, url, look string) (bool, error)

// ModelHero draws hero photos: Nano Banana Pro on KIE, about $0.09 a photo.
const ModelHero = "nano-banana-pro"

// heroKeep is how long a photo is reused. KIE keeps generated files 14 days;
// a long video's parts are all queued within minutes.
const heroKeep = 24 * time.Hour

// heroFailedFor is how long a failed photo stays failed, so every part of the
// same video falls back to words alone instead of some parts getting a new
// photo with a different face.
const heroFailedFor = 15 * time.Minute

// heroesPerHour caps the looks one person can have drawn, since each costs us
// up to three photos. Every clip without a picture now opens on one.
const heroesPerHour = 12

// ErrHeroDrawing means the photo is being drawn; ask again shortly.
var ErrHeroDrawing = errors.New("hero photo is being drawn")

// Tasks is the part of the KIE client a hero photo needs.
type Tasks interface {
	CreateModelTask(ctx context.Context, model string, input map[string]any, callbackURL string) (string, error)
	GetTask(ctx context.Context, taskID string) (kie.Task, error)
}

// HeroPhotos makes hero photos while Enabled says so. Parts of one long video
// share a look, so the first part draws the photo and the others wait for it
// and reuse it. Finished sheets are saved to the cast, so a restart or a
// second server shows the same person.
type HeroPhotos struct {
	Tasks   Tasks
	Enabled func(context.Context) bool
	// Check looks at each scene photo; one that fails is drawn once more.
	Check StillCheck
	// Cast keeps drawn sheets across restarts. Without it they are held in
	// memory only.
	Cast SheetStore
	// Copies keeps each drawn picture as the person's own file, and Uploader
	// sends it back to KIE when KIE's own link has gone. With both, a cast
	// member lasts for good.
	Copies   PictureKeeper
	Uploader kie.Uploader
	// PollEvery is how often a drawing is checked; Wait is how long it may take.
	PollEvery time.Duration
	Wait      time.Duration
	Now       func() time.Time

	mu      sync.Mutex
	drawn   map[string]*hero
	started map[string][]time.Time
}

type hero struct {
	done     chan struct{}
	url      string
	portrait string
	err      error
	at       time.Time
}

var errHeroTimedOut = errors.New("hero photo took too long")

// Sheet returns the look's pictures, starts drawing them, or says they are
// still being drawn. It never waits, so a clip's preparation does not hold a
// worker.
// A clip on its own only opens on the scene, so it asks for no portrait and
// pays for one photo, not two.
func (h *HeroPhotos) Sheet(ctx context.Context, userID, look, aspectRatio string, withPortrait bool) (Sheet, error) {
	if h == nil || h.Enabled == nil || !h.Enabled(ctx) {
		return Sheet{}, nil
	}
	entry, err := h.entry(ctx, userID, look, aspectRatio, withPortrait)
	if err != nil || entry == nil {
		return Sheet{}, err
	}
	return Sheet{Scene: entry.url, Portrait: entry.portrait}, nil
}

// Face is the scene photo without the admin switch. A talking part cannot be
// lip-synced without a face, so it always draws one; it is the same photo the
// sheet holds for the same look, so scene clips and talking parts show the
// same person.
func (h *HeroPhotos) Face(ctx context.Context, userID, look, aspectRatio string) (string, error) {
	entry, err := h.entry(ctx, userID, look, aspectRatio, true)
	if err != nil || entry == nil {
		return "", err
	}
	return entry.url, nil
}

func (h *HeroPhotos) entry(ctx context.Context, userID, look, aspectRatio string, withPortrait bool) (*hero, error) {
	if h == nil || look == "" {
		return nil, nil
	}
	key := userID + "\x00" + aspectRatio + "\x00" + look
	if !withPortrait {
		key += "\x00scene"
	}
	h.mu.Lock()
	entry, err, settled := h.held(key)
	h.mu.Unlock()
	if settled {
		return entry, err
	}
	saved, stale := h.fromCast(ctx, userID, look, aspectRatio, withPortrait)
	h.mu.Lock()
	defer h.mu.Unlock()
	if entry, err, settled := h.held(key); settled {
		return entry, err
	}
	if saved != nil {
		h.drawn[key] = saved
		return saved, nil
	}
	if stale != nil {
		entry = &hero{done: make(chan struct{}), at: h.now()}
		h.drawn[key] = entry
		go h.refresh(context.WithoutCancel(ctx), entry, userID, *stale, withPortrait)
		return nil, ErrHeroDrawing
	}
	entry, err = h.begin(userID, key)
	if err != nil {
		return nil, err
	}
	go h.draw(context.WithoutCancel(ctx), entry, userID, look, aspectRatio, withPortrait)
	return nil, ErrHeroDrawing
}

// begin books a drawing while holding the lock, unless this person has had
// their share for the hour.
func (h *HeroPhotos) begin(userID, key string) (*hero, error) {
	now := h.now()
	recent := []time.Time{}
	for _, at := range h.started[userID] {
		if now.Sub(at) < time.Hour {
			recent = append(recent, at)
		}
	}
	if len(recent) >= heroesPerHour {
		h.started[userID] = recent
		return nil, errTooManyHeroes
	}
	h.started[userID] = append(recent, now)
	entry := &hero{done: make(chan struct{}), at: now}
	h.drawn[key] = entry
	return entry, nil
}

// PersonHero draws the scene a picked person is kept in. *HeroPhotos
// satisfies it.
type PersonHero interface {
	PersonSheet(ctx context.Context, userID string, pick PersonPick, aspectRatio string) (Sheet, error)
}

// PersonPick is a person someone chose for their video from their own photos.
type PersonPick struct {
	// Key names the person, the picture shown with them and the setting, so
	// the same pick is drawn once.
	Key string
	// Photo is the person's own photo, where KIE reads it.
	Photo string
	// With is a product or place this part of the video shows, or "".
	With string
	// Setting says where they are and what is happening.
	Setting string
}

// PersonSheet returns what keeps a picked person in every shot: a scene drawn
// from their own photo, and the photo itself as the close-up. It never waits.
// An empty sheet means hidden stills are off, and the clip opens on the photo
// as it always did.
func (h *HeroPhotos) PersonSheet(ctx context.Context, userID string, pick PersonPick, aspectRatio string) (Sheet, error) {
	if h == nil || h.Enabled == nil || !h.Enabled(ctx) || pick.Photo == "" {
		return Sheet{}, nil
	}
	key := userID + "\x00person\x00" + aspectRatio + "\x00" + pick.Key
	h.mu.Lock()
	defer h.mu.Unlock()
	entry, err, settled := h.held(key)
	if settled {
		if err != nil || entry == nil {
			return Sheet{}, err
		}
		return Sheet{Scene: entry.url, Portrait: pick.Photo}, nil
	}
	entry, err = h.begin(userID, key)
	if err != nil {
		return Sheet{}, err
	}
	go h.drawPerson(context.WithoutCancel(ctx), entry, pick, aspectRatio)
	return Sheet{}, ErrHeroDrawing
}

// PersonScenePrompt is how a picked person's scene is drawn: the same person
// as in their photo, never a new face.
func PersonScenePrompt(setting string, withPicture bool) string {
	prompt := "A candid photo taken on a phone of the person in the first reference picture, with exactly the same face, hair, skin tone and build. "
	if withPicture {
		prompt += "The second reference picture is the product or place to show: keep it exactly as it is, with the person beside it or in it. "
	}
	if setting != "" {
		prompt += "Where they are and what is happening: " + setting + ". If that describes a different-looking person, the reference picture wins. "
	}
	return prompt + "Ordinary available light from a real source, true colours, no retouching or beauty filter. " +
		"Nothing written anywhere, no logos, no frames or borders."
}

func (h *HeroPhotos) drawPerson(ctx context.Context, e *hero, pick PersonPick, aspectRatio string) {
	defer close(e.done)
	defer func() {
		h.mu.Lock()
		e.at = h.now()
		h.mu.Unlock()
	}()
	ctx, cancel := context.WithTimeout(ctx, h.wait())
	defer cancel()
	references := []string{pick.Photo}
	if pick.With != "" {
		references = append(references, pick.With)
	}
	e.url, e.err = h.drawOne(ctx, PersonScenePrompt(pick.Setting, pick.With != ""), references, aspectRatio)
}

// Known returns the pictures already drawn for a look, with their close-up,
// and never draws any. The quality check uses it to compare a finished clip
// with the person it was meant to show.
func (h *HeroPhotos) Known(ctx context.Context, userID, look, aspectRatio string) (Sheet, bool) {
	if h == nil || look == "" {
		return Sheet{}, false
	}
	key := userID + "\x00" + aspectRatio + "\x00" + look
	h.mu.Lock()
	entry, err, settled := h.held(key)
	h.mu.Unlock()
	if !settled {
		entry, _ = h.fromCast(ctx, userID, look, aspectRatio, true)
	}
	if err != nil || entry == nil || entry.portrait == "" {
		return Sheet{}, false
	}
	return Sheet{Scene: entry.url, Portrait: entry.portrait}, true
}

// held answers from memory while holding the lock: a sheet in hand, one being
// drawn, or one that failed a moment ago. Unsettled means it must be looked up
// or drawn.
func (h *HeroPhotos) held(key string) (*hero, error, bool) {
	if h.drawn == nil {
		h.drawn = map[string]*hero{}
		h.started = map[string][]time.Time{}
	}
	now := h.now()
	if len(h.drawn) > 500 {
		for k, old := range h.drawn {
			if isDone(old) && now.Sub(old.at) >= heroKeep {
				delete(h.drawn, k)
			}
		}
	}
	entry, ok := h.drawn[key]
	switch {
	case !ok:
		return nil, nil, false
	case !isDone(entry):
		return nil, ErrHeroDrawing, true
	case entry.err == nil && now.Sub(entry.at) < heroKeep:
		return entry, nil, true
	case entry.err != nil && now.Sub(entry.at) < heroFailedFor:
		return nil, entry.err, true
	}
	return nil, nil, false
}

// fromCast finds a sheet drawn before a restart or by another server: one
// whose links KIE still serves, or a stale one that can be served again from
// the person's own copies. A cast that cannot be read is treated as empty, so
// the video is still made.
func (h *HeroPhotos) fromCast(ctx context.Context, userID, look, aspectRatio string, withPortrait bool) (*hero, *SavedSheet) {
	if h.Cast == nil {
		return nil, nil
	}
	saved, found, err := h.Cast.Find(ctx, userID, castKey(look, aspectRatio, withPortrait))
	if err != nil {
		slog.Warn("saved cast could not be read, drawing the look again", "error", err)
		return nil, nil
	}
	if !found {
		return nil, nil
	}
	whole := saved.Sheet.Scene != "" && (!withPortrait || saved.Sheet.Portrait != "")
	if whole && h.now().Before(saved.LinksUntil) {
		done := make(chan struct{})
		close(done)
		return &hero{done: done, url: saved.Sheet.Scene, portrait: saved.Sheet.Portrait, at: h.now()}, nil
	}
	if h.Copies != nil && h.Uploader != nil && saved.hasCopies(withPortrait) {
		return nil, &saved
	}
	return nil, nil
}

// refresh serves a stale sheet again from the person's own copies, so the
// face stays the same however old it is. If a copy is gone the look is drawn
// again.
func (h *HeroPhotos) refresh(ctx context.Context, e *hero, userID string, saved SavedSheet, withPortrait bool) {
	limited, cancel := context.WithTimeout(ctx, h.wait())
	scene, err := h.rehost(limited, userID, saved.SceneMediaID)
	portrait := ""
	if err == nil && withPortrait {
		portrait, err = h.rehost(limited, userID, saved.PortraitMediaID)
	}
	cancel()
	if err != nil {
		slog.Warn("saved cast picture could not be read back, drawing the look again", "error", err)
		h.draw(ctx, e, userID, saved.Look, saved.AspectRatio, withPortrait)
		return
	}
	e.url, e.portrait = scene, portrait
	saved.Sheet, saved.LinksUntil = Sheet{Scene: scene, Portrait: portrait}, h.now().Add(rehostKeep)
	if err := h.Cast.Save(ctx, userID, castKey(saved.Look, saved.AspectRatio, withPortrait), saved); err != nil {
		slog.Warn("refreshed sheet could not be saved to the cast", "error", err)
	}
	h.mu.Lock()
	e.at = h.now()
	h.mu.Unlock()
	close(e.done)
}

// keep saves a finished sheet to the cast with the person's own copy of each
// picture. A sheet missing its close-up is not saved, so the next video draws
// a whole one.
func (h *HeroPhotos) keep(ctx context.Context, e *hero, userID, look, aspectRatio string, withPortrait bool) {
	if h.Cast == nil || e.url == "" || (withPortrait && e.portrait == "") {
		return
	}
	now := h.now()
	saved := SavedSheet{
		Name: CastName(look), Look: look, AspectRatio: aspectRatio,
		Sheet:   Sheet{Scene: e.url, Portrait: e.portrait},
		DrawnAt: now, LinksUntil: now.Add(castKeep),
		SceneMediaID:    h.copyPicture(ctx, userID, e.url, "Cast scene"),
		PortraitMediaID: h.copyPicture(ctx, userID, e.portrait, "Cast close-up"),
	}
	if err := h.Cast.Save(ctx, userID, castKey(look, aspectRatio, withPortrait), saved); err != nil {
		slog.Warn("drawn sheet could not be saved to the cast", "error", err)
	}
}

var errTooManyHeroes = errors.New("too many hero photos this hour")

func isDone(e *hero) bool {
	select {
	case <-e.done:
		return true
	default:
		return false
	}
}

// ScenePrompt is how a look is drawn: an ordinary phone photo, never a
// polished render, so the video made from it looks filmed.
func ScenePrompt(look string) string {
	return "A candid photo taken on a phone, of: " + look +
		". Ordinary available light from a real source, true colours, natural healthy skin with ordinary texture, natural hair, " +
		"a little sensor noise, no retouching or beauty filter. One person or place clearly in view. " +
		"Nothing written anywhere, no logos, no frames or borders."
}

// PortraitPrompt draws the close-up that goes with a scene photo.
const PortraitPrompt = "A close-up phone photo of the same person as in the reference picture, facing the camera, " +
	"head and shoulders, with exactly the same face, hair, skin and clothes, in the same light and place. " +
	"If there is no person, a close-up of the main subject instead. Nothing written anywhere, no logos."

func (h *HeroPhotos) draw(ctx context.Context, e *hero, userID, look, aspectRatio string, withPortrait bool) {
	defer close(e.done)
	defer func() {
		h.mu.Lock()
		e.at = h.now()
		h.mu.Unlock()
	}()
	ctx, cancel := context.WithTimeout(ctx, h.wait())
	defer cancel()
	scene, err := h.drawOne(ctx, ScenePrompt(look), nil, aspectRatio)
	if err != nil {
		e.err = err
		return
	}
	if h.Check != nil {
		ok, err := h.Check(ctx, scene, look)
		if err != nil {
			slog.Warn("hero photo check failed, using the photo", "error", err)
		} else if !ok {
			slog.Info("hero photo looked fake, drawing it again")
			if again, err := h.drawOne(ctx, ScenePrompt(look), nil, aspectRatio); err == nil {
				scene = again
			}
		}
	}
	e.url = scene
	if !withPortrait {
		h.keep(ctx, e, userID, look, aspectRatio, withPortrait)
		return
	}
	portrait, err := h.drawOne(ctx, PortraitPrompt, []string{scene}, aspectRatio)
	if err != nil {
		slog.Warn("hero portrait failed, the look keeps its scene photo only", "error", err)
		return
	}
	e.portrait = portrait
	h.keep(ctx, e, userID, look, aspectRatio, withPortrait)
}

// drawOne draws one photo and waits for it.
func (h *HeroPhotos) drawOne(ctx context.Context, prompt string, references []string, aspectRatio string) (string, error) {
	input := map[string]any{
		"prompt":        prompt,
		"aspect_ratio":  aspectRatio,
		"resolution":    "1K",
		"output_format": "jpg",
	}
	if len(references) > 0 {
		input["image_input"] = references
	}
	taskID, err := h.Tasks.CreateModelTask(ctx, ModelHero, input, "")
	if err != nil {
		return "", fmt.Errorf("start hero photo: %w", err)
	}
	slog.Info("hero photo drawn", "model", ModelHero, "task_id", taskID, "approx_usd", 0.09)
	tick := time.NewTicker(h.pollEvery())
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			return "", errHeroTimedOut
		case <-tick.C:
		}
		task, err := h.Tasks.GetTask(ctx, taskID)
		if err != nil {
			continue
		}
		switch task.State {
		case kie.StateSuccess:
			if len(task.ResultURLs) == 0 {
				return "", errors.New("hero photo finished without a file")
			}
			return task.ResultURLs[0], nil
		case kie.StateFailed:
			return "", fmt.Errorf("hero photo failed: %s %s", task.FailCode, task.FailMsg)
		}
	}
}

func (h *HeroPhotos) now() time.Time {
	if h.Now != nil {
		return h.Now()
	}
	return time.Now()
}

func (h *HeroPhotos) pollEvery() time.Duration {
	if h.PollEvery > 0 {
		return h.PollEvery
	}
	return 3 * time.Second
}

func (h *HeroPhotos) wait() time.Duration {
	if h.Wait > 0 {
		return h.Wait
	}
	return 6 * time.Minute
}
