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

// HeroMaker draws one photo of a look, the same for every clip that asks for
// it, and returns where KIE keeps it. An empty URL means none is made.
type HeroMaker interface {
	Hero(ctx context.Context, userID, look, aspectRatio string) (string, error)
}

// ModelHero draws hero photos: Nano Banana Pro on KIE, about $0.09 a photo.
const ModelHero = "nano-banana-pro"

// heroKeep is how long a photo is reused. KIE keeps generated files 14 days;
// a long video's parts are all queued within minutes.
const heroKeep = 24 * time.Hour

// heroFailedFor is how long a failed photo stays failed, so every part of the
// same video falls back to words alone instead of some parts getting a new
// photo with a different face.
const heroFailedFor = 15 * time.Minute

// heroesPerHour caps the photos one person can have drawn, since each costs us.
const heroesPerHour = 5

// ErrHeroDrawing means the photo is being drawn; ask again shortly.
var ErrHeroDrawing = errors.New("hero photo is being drawn")

// Tasks is the part of the KIE client a hero photo needs.
type Tasks interface {
	CreateModelTask(ctx context.Context, model string, input map[string]any, callbackURL string) (string, error)
	GetTask(ctx context.Context, taskID string) (kie.Task, error)
}

// HeroPhotos makes hero photos while Enabled says so. Parts of one long video
// share a look, so the first part draws the photo and the others wait for it
// and reuse it. Photos are held in memory: after a restart a look is drawn
// again, which costs one more photo and nothing else.
type HeroPhotos struct {
	Tasks   Tasks
	Enabled func(context.Context) bool
	// PollEvery is how often a drawing is checked; Wait is how long it may take.
	PollEvery time.Duration
	Wait      time.Duration
	Now       func() time.Time

	mu      sync.Mutex
	drawn   map[string]*hero
	started map[string][]time.Time
}

type hero struct {
	done chan struct{}
	url  string
	err  error
	at   time.Time
}

var errHeroTimedOut = errors.New("hero photo took too long")

// Hero returns the look's photo, starts drawing it, or says it is still being
// drawn. It never waits, so a clip's preparation does not hold a worker.
func (h *HeroPhotos) Hero(ctx context.Context, userID, look, aspectRatio string) (string, error) {
	if h == nil || h.Enabled == nil || !h.Enabled(ctx) {
		return "", nil
	}
	return h.Face(ctx, userID, look, aspectRatio)
}

// Face is Hero without the admin switch. A talking part cannot be lip-synced
// without a face, so it always draws one; it is the same photo Hero returns
// for the same look, so scene clips and talking parts show the same person.
func (h *HeroPhotos) Face(ctx context.Context, userID, look, aspectRatio string) (string, error) {
	if h == nil || look == "" {
		return "", nil
	}
	key := userID + "\x00" + aspectRatio + "\x00" + look
	h.mu.Lock()
	defer h.mu.Unlock()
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
	if entry, ok := h.drawn[key]; ok {
		switch {
		case !isDone(entry):
			return "", ErrHeroDrawing
		case entry.err == nil && now.Sub(entry.at) < heroKeep:
			return entry.url, nil
		case entry.err != nil && now.Sub(entry.at) < heroFailedFor:
			return "", entry.err
		}
	}
	recent := []time.Time{}
	for _, at := range h.started[userID] {
		if now.Sub(at) < time.Hour {
			recent = append(recent, at)
		}
	}
	if len(recent) >= heroesPerHour {
		h.started[userID] = recent
		return "", errTooManyHeroes
	}
	h.started[userID] = append(recent, now)
	entry := &hero{done: make(chan struct{}), at: now}
	h.drawn[key] = entry
	go h.draw(context.WithoutCancel(ctx), entry, look, aspectRatio)
	return "", ErrHeroDrawing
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

func (h *HeroPhotos) draw(ctx context.Context, e *hero, look, aspectRatio string) {
	defer close(e.done)
	defer func() {
		h.mu.Lock()
		e.at = h.now()
		h.mu.Unlock()
	}()
	ctx, cancel := context.WithTimeout(ctx, h.wait())
	defer cancel()
	taskID, err := h.Tasks.CreateModelTask(ctx, ModelHero, map[string]any{
		"prompt": "A realistic photo taken on a phone, natural light, of: " + look +
			". One person or place clearly in view, nothing written anywhere, no logos, no frames or borders.",
		"aspect_ratio":  aspectRatio,
		"resolution":    "1K",
		"output_format": "jpg",
	}, "")
	if err != nil {
		e.err = fmt.Errorf("start hero photo: %w", err)
		return
	}
	slog.Info("hero photo drawn", "model", ModelHero, "task_id", taskID, "approx_usd", 0.09)
	tick := time.NewTicker(h.pollEvery())
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			e.err = errHeroTimedOut
			return
		case <-tick.C:
		}
		task, err := h.Tasks.GetTask(ctx, taskID)
		if err != nil {
			continue
		}
		switch task.State {
		case kie.StateSuccess:
			if len(task.ResultURLs) == 0 {
				e.err = errors.New("hero photo finished without a file")
				return
			}
			e.url = task.ResultURLs[0]
			return
		case kie.StateFailed:
			e.err = fmt.Errorf("hero photo failed: %s %s", task.FailCode, task.FailMsg)
			return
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
	return 4 * time.Minute
}
