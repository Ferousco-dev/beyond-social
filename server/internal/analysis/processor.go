package analysis

import (
	"context"
	"errors"
	"log/slog"
	"regexp"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/Ferousco-dev/beyond-social/server/internal/mediatime"
	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
	"github.com/Ferousco-dev/beyond-social/server/internal/safenet"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
	"google.golang.org/genai"
)

const (
	Lease         = 5 * time.Minute
	HandleTimeout = 4*time.Minute + 30*time.Second
	maxJobAge     = 20 * time.Minute
	maxAttempts   = 3

	// MaxInlineBytes is the largest video sent in one Gemini request. The API
	// takes 100 MB since January 2026, but the SDK copies the request twice in
	// memory and three analyses run at once on a 512 MB server, so it stays
	// at 18 MB until large files go through the Files API.
	MaxInlineBytes = 18 << 20

	// MaxVideoBytes is the largest video we fetch to watch. Anything over
	// Gemini's inline size goes up through its Files API straight from this
	// buffer, so a phone video of a few minutes in HD fits. Three analyses at
	// once stay near 150 MB, inside the server's memory.
	MaxVideoBytes = 50 << 20

	stageFetching = "fetching"
	stageWatching = "watching"

	msgTooLarge    = "That video is too large to analyse. Try a shorter one."
	msgUnusable    = "I could not open that video. It may be private, removed, or not a normal video post."
	msgUnavailable = provider.UserMessage
	msgTimedOut    = "Watching the video took too long. Please try again."
)

// Watcher is the model call: it looks at media and answers in JSON.
type Watcher interface {
	GenerateJSONFromMedia(ctx context.Context, system, user string, media []gemini.Media, schema *genai.Schema) ([]byte, gemini.Usage, error)
}

// Resolver turns a TikTok or Instagram page into a fetchable video file URL.
type Resolver interface {
	Resolve(ctx context.Context, p video.Platform, pageURL string) (string, error)
}

// Uploads reads a user's own uploaded file, refusing anyone else's.
type Uploads interface {
	Load(ctx context.Context, userID, id string, max int64) ([]byte, string, error)
}

// Fetcher downloads untrusted media with size and address limits.
type Fetcher interface {
	Fetch(ctx context.Context, rawURL string, maxBytes int64) ([]byte, error)
}

type Processor struct {
	Jobs     *jobs.Service
	Watcher  Watcher
	Resolver Resolver
	Fetcher  Fetcher
	// Uploads reads a video the user uploaded. Optional.
	Uploads Uploads
	// Stored keeps previewed videos. Optional: without it, fetch jobs fail.
	Stored Stored
	Alerts alerts.Reporter
	// Crashes records failures on our side with their real cause, so they show
	// on the admin Alerts page instead of only in the server log. Optional.
	Crashes CrashReporter
	Now     func() time.Time
}

// CrashReporter records a failure in our own pipeline (alerts.Service).
type CrashReporter interface {
	Crash(ctx context.Context, c alerts.Crash)
}

func (p *Processor) now() time.Time {
	if p.Now != nil {
		return p.Now()
	}
	return time.Now()
}

// Handle runs one claimed analysis from start to finish. Nothing here is billed
// per attempt (the user's credits were held when the job was created), so a
// retry after a crash simply starts again.
func (p *Processor) Handle(ctx context.Context, job jobs.Job) {
	if p.now().Sub(job.CreatedAt) > maxJobAge {
		p.fail(ctx, job, msgTimedOut)
		return
	}
	if !p.advance(ctx, job, jobs.Update{Status: jobs.StatusRunning, Stage: ptr(stageFetching), Progress: ptr(10)}) {
		return
	}
	source := map[string]any{"kind": "upload"}
	var media gemini.Media
	var err error
	if mediaID := str(job.Input, "media_id"); mediaID != "" {
		source["media_id"] = mediaID
		media, err = p.loadUpload(ctx, job.UserID, mediaID)
	} else {
		link, ok := ParseLink(str(job.Input, "url"))
		if !ok {
			p.fail(ctx, job, msgUnusable)
			return
		}
		source = map[string]any{"kind": string(link.Kind), "url": link.URL}
		media, err = p.load(ctx, link)
		if err == nil {
			p.keep(ctx, job, media, source)
		}
	}
	if err != nil {
		p.failed(ctx, job, err)
		return
	}
	media.Start, media.End = clipOf(job.Input)
	media.FPS = watchFPS
	p.advance(ctx, job, jobs.Update{Stage: ptr(stageWatching), Progress: ptr(40), Result: map[string]any{"source": source}})

	watchStart := p.now()
	data, _, err := p.Watcher.GenerateJSONFromMedia(gemini.TagJob(ctx, "video_analysis", job.UserID, job.ID), system, prompt(job), []gemini.Media{media}, schema())
	slog.Info("analysis watched", "job_id", job.ID, "watch_ms", p.now().Sub(watchStart).Milliseconds())
	if err != nil {
		p.watchFailed(ctx, job, err, media.URI != "")
		return
	}
	result, err := Decode(data)
	if err != nil {
		slog.Warn("analysis reply rejected", "job_id", job.ID, "error", err)
		p.retry(ctx, job)
		return
	}
	length, _ := mediatime.Seconds(media.Data, media.MIME)
	result = result.onClock(length)
	p.advance(ctx, job, jobs.Update{
		Status: jobs.StatusCompleted, Progress: ptr(100),
		Result: map[string]any{"analysis": toMap(result), "source": source},
	})
}

// keep saves a downloaded reference video in the person's storage, so the
// video model can be shown the same camera moves later. A video that cannot be
// kept is still watched: only the copying of its moves is lost.
func (p *Processor) keep(ctx context.Context, job jobs.Job, media gemini.Media, source map[string]any) {
	if p.Stored == nil || len(media.Data) == 0 {
		return
	}
	item, err := p.Stored.StoreVideo(ctx, job.UserID, job.ID, "Reference video", media.Data)
	if err != nil {
		slog.Warn("reference video not kept", "job_id", job.ID, "error", err)
		return
	}
	source["media_id"] = item.ID
}

// watchFPS is how many frames a second Gemini looks at. The default of one
// misses camera moves, turns and gestures that the remake has to copy.
const watchFPS = 3

// load returns something Gemini can watch. YouTube is handed over by link;
// TikTok and Instagram are fetched through Apify first.
func (p *Processor) load(ctx context.Context, link Link) (gemini.Media, error) {
	if link.Kind == KindYouTube {
		return gemini.Media{URI: link.URL}, nil
	}
	start := p.now()
	fileURL, err := p.Resolver.Resolve(ctx, video.Platform(link.Kind), link.URL)
	if err != nil {
		return gemini.Media{}, err
	}
	resolved := p.now()
	data, err := p.Fetcher.Fetch(ctx, fileURL, MaxVideoBytes)
	if err != nil {
		return gemini.Media{}, err
	}
	slog.Info("analysis media loaded", "kind", link.Kind, "resolve_ms", resolved.Sub(start).Milliseconds(),
		"fetch_ms", p.now().Sub(resolved).Milliseconds(), "bytes", len(data))
	mime, err := safenet.SniffVideo(data)
	if err != nil {
		return gemini.Media{}, err
	}
	return gemini.Media{Data: data, MIME: mime}, nil
}

// failed decides between retrying and giving up, and tells an operator when the
// cause is credit or a key rather than this one video.
func (p *Processor) failed(ctx context.Context, job jobs.Job, err error) {
	switch {
	case errors.Is(ctx.Err(), context.Canceled):
		return // shutting down: the lease expires and the job is picked up again
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		// The step ran out of time. Left alone it would be picked up again and
		// paid for again with no limit, so it counts as an attempt.
		slog.Warn("video analysis step ran out of time", "job_id", job.ID, "attempt", job.RetryCount+1)
		p.retry(ctx, job)
		return
	}
	alerts.Report(ctx, p.Alerts, err, alerts.Context{Source: "video analysis", UserID: job.UserID, Resource: job.ID})
	slog.Warn("video analysis failed", "job_id", job.ID, "attempt", job.RetryCount+1, "error", err)
	var pe *provider.Error
	switch {
	case errors.Is(err, safenet.ErrTooLarge), errors.Is(err, media.ErrTooLarge):
		p.fail(ctx, job, msgTooLarge)
	case errors.Is(err, media.ErrNotFound), errors.Is(err, media.ErrNotUploaded):
		p.fail(ctx, job, msgUnusable)
	case errors.Is(err, safenet.ErrBadMediaType), errors.Is(err, safenet.ErrBlockedURL), errors.Is(err, video.ErrNoVideoFile):
		// Usually the post itself, but a scraper that changed its output looks
		// the same, so the cause is kept where an admin can see it.
		p.crashed(ctx, job, err)
		p.fail(ctx, job, msgUnusable)
	case errors.As(err, &pe) && provider.Classify(err) == provider.ClassRejected:
		p.crashed(ctx, job, err)
		p.fail(ctx, job, msgUnusable)
	case provider.IsTransient(err):
		p.retry(ctx, job)
	default:
		p.crashed(ctx, job, err)
		p.fail(ctx, job, msgUnavailable)
	}
}

// watchFailed handles the model refusing to watch. When it opens the link
// itself (YouTube), a refusal means the video is private or gone. When we sent
// it the file, the file was fine, so a refusal is our problem: the person is
// told to try later, and the cause goes to the admin Alerts page.
func (p *Processor) watchFailed(ctx context.Context, job jobs.Job, err error, openedByLink bool) {
	if ctx.Err() != nil {
		p.failed(ctx, job, err)
		return
	}
	if openedByLink || provider.Classify(err) != provider.ClassRejected {
		p.failed(ctx, job, err)
		return
	}
	slog.Warn("video analysis refused by the model", "job_id", job.ID, "error", err)
	p.crashed(ctx, job, err)
	p.fail(ctx, job, msgUnavailable)
}

// crashed records the real cause of a failure on our side.
func (p *Processor) crashed(ctx context.Context, job jobs.Job, err error) {
	if p.Crashes == nil {
		return
	}
	p.Crashes.Crash(ctx, alerts.Crash{Kind: alerts.KindServerError, Where: "video analysis", Message: withoutLinks(err.Error()), UserID: job.UserID})
}

// links in an error can be signed download addresses that carry an access
// token, so they are left out of anything an admin is sent.
var links = regexp.MustCompile(`https?://\S+`)

func withoutLinks(s string) string { return links.ReplaceAllString(s, "<link>") }

func (p *Processor) retry(ctx context.Context, job jobs.Job) {
	if job.RetryCount+1 >= maxAttempts {
		p.fail(ctx, job, msgUnavailable)
		return
	}
	next := p.now().Add(time.Duration(10<<job.RetryCount) * time.Second)
	// Detached, so a retry is recorded even when the step's own time ran out.
	saveCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 20*time.Second)
	defer cancel()
	p.advance(saveCtx, job, jobs.Update{Stage: ptr(stageFetching), RetryDelta: 1, NextRun: &next})
}

func (p *Processor) fail(ctx context.Context, job jobs.Job, message string) {
	// Detached so the failure is recorded even while shutting down.
	saveCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 20*time.Second)
	defer cancel()
	p.advance(saveCtx, job, jobs.Update{Status: jobs.StatusFailed, Error: message})
}

func (p *Processor) advance(ctx context.Context, job jobs.Job, u jobs.Update) bool {
	if _, err := p.Jobs.Advance(ctx, job.ID, u); err != nil {
		if !errors.Is(err, jobs.ErrInvalidTransition) && ctx.Err() == nil {
			slog.Error("advance analysis job", "job_id", job.ID, "error", err)
		}
		return false
	}
	return true
}

func str(m map[string]any, key string) string {
	s, _ := m[key].(string)
	return s
}

func ptr[T any](v T) *T { return &v }

// clipOf reads the chosen part of the video from a job's input. A job without
// one, or with one that is not sensible, watches the whole video.
func clipOf(input map[string]any) (time.Duration, time.Duration) {
	start, okStart := input["clip_start"].(float64)
	end, okEnd := input["clip_end"].(float64)
	if !okStart || !okEnd || !(Clip{Start: start, End: end}).Valid() {
		return 0, 0
	}
	return time.Duration(start * float64(time.Second)), time.Duration(end * float64(time.Second))
}

func (p *Processor) loadUpload(ctx context.Context, userID, id string) (gemini.Media, error) {
	if p.Uploads == nil {
		return gemini.Media{}, video.ErrNoVideoFile
	}
	data, mime, err := p.Uploads.Load(ctx, userID, id, MaxVideoBytes)
	if err != nil {
		return gemini.Media{}, err
	}
	return gemini.Media{Data: data, MIME: mime}, nil
}

// prompt is the instruction sent with the video, plus anything the person asked
// the analysis to pay attention to.
func prompt(job jobs.Job) string {
	notes := str(job.Input, "notes")
	if notes == "" {
		return "Analyse this video."
	}
	return "Analyse this video.\n\nThe person who will remake it asked for this to be kept in mind:\n" + notes
}
