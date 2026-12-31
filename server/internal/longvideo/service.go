package longvideo

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/funds"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
	"github.com/Ferousco-dev/beyond-social/server/internal/scenes"
	"github.com/google/uuid"
)

// Messages the person may see. Plain, and never a provider's own words.
const (
	msgOutOfCredits = "You ran out of credits. It carries on by itself once you top up."
	msgLimit        = "You reached your plan's limit for now. It carries on by itself when it refills."
	msgPartGaveUp   = "One part could not be made after a few tries. Its credits were returned."
	msgPartKept     = "One part could not be finished. What was already made for it was charged, so tell us and we will return those credits."
	msgUnsaved      = "This part was made but could not be saved. Tell us and we will return its credits."
	// MaxCopyTries is how often saving a finished clip is tried, once a tick, before the part stops.
	MaxCopyTries     = 30
	msgDone          = "Every part is on your timeline, in order."
	msgWaitedTooLong = "This video waited too long for credits, so it stopped. The parts already made are on your timeline."
)

// Service runs long videos. NewKey makes idempotency keys; tests fix it.
type Service struct {
	Store    Store
	Scenes   Scenes
	Voices   Voices
	Talking  Talking
	Jobs     Jobs
	Media    Media
	Notifier Notifier
	// Funds refuses a video the provider account cannot pay for in full. Optional.
	Funds  Funds
	NewKey func() string
	// Now is the clock; tests fix it.
	Now func() time.Time
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now()
}

func (s *Service) newKey() string {
	if s.NewKey != nil {
		return s.NewKey()
	}
	return uuid.NewString()
}

// Create checks a new long video, saves it and takes its first step at once,
// so a person without the credits for the first part hears so straight away
// and nothing is saved. The key makes a repeated request return the same video.
func (s *Service) Create(ctx context.Context, v Video, key string) (Video, bool, error) {
	if err := validate(&v); err != nil {
		return Video{}, false, err
	}
	saved, isNew, err := s.Store.Create(ctx, v, key)
	if err != nil || !isNew {
		return saved, false, err
	}
	if s.Funds != nil {
		if err := s.Funds.Check(ctx, fundsFor(saved)); err != nil {
			if delErr := s.Store.Delete(ctx, saved.UserID, saved.ID); delErr != nil {
				slog.Error("long video: remove unfunded video", "id", saved.ID, "error", delErr)
			}
			return Video{}, false, err
		}
	}
	stepped, next, startErr := s.step(ctx, saved)
	if startErr != nil && !started(stepped) && kind(startErr) != refusalBusy && kind(startErr) != refusalOther {
		if delErr := s.Store.Delete(ctx, saved.UserID, saved.ID); delErr != nil {
			slog.Error("long video: remove unstarted video", "id", saved.ID, "error", delErr)
		}
		return Video{}, false, startErr
	}
	if err := s.Store.Save(ctx, stepped, next); err != nil {
		return Video{}, false, err
	}
	return stepped, true, nil
}

// fundsFor is what a new video still has to pay for: every part with no file yet.
func fundsFor(v Video) funds.Request {
	r := funds.Request{UserID: v.UserID, VideoID: v.ID, Need: funds.Need{Sound: v.Sound}}
	for _, p := range v.Parts {
		if p.Done() || p.MediaID != "" {
			continue
		}
		if p.Talk && !p.Spoken {
			r.Need.TalkSeconds += p.Seconds
		} else {
			r.Need.ClipSeconds += p.Seconds
		}
		for _, key := range []string{p.Key, p.VoiceKey} {
			if key != "" {
				r.Keys = append(r.Keys, key)
			}
		}
	}
	return r
}

// Get reads one of the person's own long videos.
func (s *Service) Get(ctx context.Context, userID, id string) (Video, error) {
	return s.Store.Get(ctx, userID, id)
}

// Recent lists the person's videos being made, and those finished in the last day.
func (s *Service) Recent(ctx context.Context, userID string) ([]Video, error) {
	return s.Store.Recent(ctx, userID, time.Now().Add(-RecentWindow), 20)
}

// Handle takes one step of a claimed video and saves it. A worker calls it.
func (s *Service) Handle(ctx context.Context, v Video) {
	stepped, next, _ := s.step(ctx, v)
	saveCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	if err := s.Store.Save(saveCtx, stepped, next); err != nil {
		slog.Error("long video: save step", "id", v.ID, "error", err)
	}
}

// started reports whether any AI part has begun, so the person has spent something.
func started(v Video) bool {
	for _, p := range v.Parts {
		if p.JobID != "" || p.VoiceJobID != "" {
			return true
		}
	}
	return false
}

// step moves every part on as far as it can go now, then decides the video's
// state. It returns when to look again and, for Create, why the first start
// was refused.
func (s *Service) step(ctx context.Context, v Video) (Video, time.Duration, error) {
	if v.State == StateCompleted || v.State == StateFailed {
		return v, 0, nil
	}
	if v.State == StatePaused && !v.CreatedAt.IsZero() && s.now().Sub(v.CreatedAt) > PausedGiveUpAfter {
		return s.stopWaiting(v), 0, nil
	}
	for i := range v.Parts {
		if v.Parts[i].State == PartRunning {
			s.check(ctx, v, &v.Parts[i])
		}
	}
	var refused error
	inFlight := 0
	for _, p := range v.Parts {
		if p.State == PartRunning {
			inFlight++
		}
	}
	v.State, v.Message = StateRunning, ""
	for i := range v.Parts {
		if inFlight >= MaxInFlight {
			break
		}
		p := &v.Parts[i]
		if p.State != PartPending {
			continue
		}
		err := s.start(ctx, v, p)
		if err == nil {
			inFlight++
			continue
		}
		refused = err
		switch kind(err) {
		case refusalBusy:
		case refusalCredits:
			v.State, v.Message = StatePaused, msgOutOfCredits
			s.unpaid(p)
		case refusalLimit:
			v.State, v.Message = StatePaused, msgLimit
			s.unpaid(p)
		case refusalPermanent:
			p.Attempts = MaxAttempts
			giveUp(p)
			continue
		default:
			p.Attempts++
			if p.Attempts >= MaxAttempts {
				giveUp(p)
				continue
			}
		}
		break
	}
	return s.settle(v), s.wait(v), refused
}

// stopWaiting ends a video that waited too long: parts not yet started are
// dropped, so nothing more is charged, and the video is marked stopped.
func (s *Service) stopWaiting(v Video) Video {
	for i := range v.Parts {
		if v.Parts[i].State == PartPending {
			v.Parts[i].State, v.Parts[i].Message = PartFailed, msgWaitedTooLong
		}
	}
	v.State, v.Message = StateFailed, msgWaitedTooLong
	return v
}

// settle marks the video finished once every part is in or nothing is left to try.
func (s *Service) settle(v Video) Video {
	allDone, anyFailed, anyLeft := true, false, false
	for _, p := range v.Parts {
		if !p.Done() {
			allDone = false
		}
		switch p.State {
		case PartFailed:
			anyFailed = true
		case PartPending, PartRunning:
			anyLeft = true
		}
	}
	switch {
	case allDone:
		v.State, v.Message = StateCompleted, msgDone
		if v.NotifyEmail && s.Notifier != nil {
			s.Notifier.ProjectReady(v.UserID, v.ProjectID)
		}
	case anyFailed && !anyLeft:
		v.State, v.Message = StateFailed, failedMessage(v)
		if v.NotifyEmail && s.Notifier != nil {
			s.Notifier.ProjectFailed(v.UserID, v.ProjectID)
		}
	}
	return v
}

func (s *Service) wait(v Video) time.Duration {
	switch v.State {
	case StatePaused:
		return PausedEvery
	case StateRunning:
		return Every
	}
	return 0
}

type refusal int

const (
	refusalOther refusal = iota
	refusalBusy
	refusalCredits
	refusalLimit
	refusalPermanent
)

// kind sorts a refused start: wait for a free slot, wait for credits, give up, or try again later.
func kind(err error) refusal {
	switch {
	case errors.Is(err, generate.ErrTooManyBusy), errors.Is(err, kietools.ErrTooManyBusy), errors.Is(err, kietools.ErrVoiceNotReady):
		return refusalBusy
	case errors.Is(err, credits.ErrInsufficient):
		return refusalCredits
	case errors.Is(err, credits.ErrDailyLimit):
		return refusalLimit
	case errors.Is(err, generate.ErrInvalid), errors.Is(err, kietools.ErrInvalid), errors.Is(err, credits.ErrUpgradeRequired), errors.Is(err, credits.ErrUnavailable):
		return refusalPermanent
	}
	return refusalOther
}

// unpaid gives a part that could not be paid for new keys. The refused start
// is kept under the old key as a failed job, and asking again with that key
// would hand it back as if the clip had been tried and had failed.
func (s *Service) unpaid(p *Part) {
	if p.JobID == "" && p.Key != "" {
		p.Key = s.newKey()
	}
	if p.VoiceJobID == "" && p.VoiceKey != "" {
		p.VoiceKey = s.newKey()
	}
}

// start begins a pending part: its voice first when said to the camera, its
// voice and its clip together when heard over the pictures, or just its clip.
func (s *Service) start(ctx context.Context, v Video, p *Part) error {
	if p.Spoken && p.Says != "" {
		return s.startSpoken(ctx, v, p)
	}
	if p.Says != "" && !p.InTake && p.VoiceJobID == "" {
		args := map[string]any{"text": takeText(v, p.Position)}
		if v.Voice != "" {
			args["voice"] = v.Voice
		}
		job, _, err := s.Voices.Submit(ctx, v.UserID, kietools.JobSpeech, args, p.VoiceKey)
		if err != nil {
			return err
		}
		p.VoiceJobID = job.ID
		if p.Talk {
			p.State = PartRunning
			return nil
		}
	}
	if p.Talk && p.VoiceJobID != "" || p.JobID != "" {
		// Kept from a try whose other half failed: a talking clip is made from
		// its voice once that is read, and a clip already made is not made again.
		p.State = PartRunning
		return nil
	}
	image := p.ImageMediaID
	if image == "" {
		image = v.ImageMediaID
	}
	sound := v.Sound && !voiced(v)
	job, _, err := s.Scenes.Submit(ctx, v.UserID, generate.Request{
		Scenes:        cutsOf(*p),
		AspectRatio:   v.AspectRatio,
		Sound:         sound,
		ImageMediaID:  image,
		PersonMediaID: p.PersonMediaID,
		PlaceMediaIDs: p.PlaceMediaIDs,
		Look:          lookOf(v),
		OnScreen:      p.OnScreen,
		FilmedBy:      p.FilmedBy,
		Language:      p.Language,
		Camera:        p.Camera,
		Manner:        p.Manner,

		ReferenceMediaID: p.ReferenceMediaID,
		ReferenceStart:   p.ReferenceStart,
	}, p.Key)
	if err != nil {
		return err
	}
	p.JobID, p.State = job.ID, PartRunning
	return nil
}

// startSpoken films a part whose words the video model says itself: one take
// with the sound on, the person kept by their photo and not opened on it.
func (s *Service) startSpoken(ctx context.Context, v Video, p *Part) error {
	if p.JobID != "" {
		p.State = PartRunning
		return nil
	}
	image := p.ImageMediaID
	if image == "" {
		image = v.ImageMediaID
	}
	job, _, err := s.Scenes.Submit(ctx, v.UserID, generate.Request{
		Scenes:        []generate.Scene{{Prompt: SpokenPrompt(*p), Seconds: p.Seconds}},
		AspectRatio:   v.AspectRatio,
		Sound:         true,
		ImageMediaID:  image,
		PersonMediaID: p.PersonMediaID,
		VoiceMediaID:  p.PersonVoiceMediaID,
		PlaceMediaIDs: p.PlaceMediaIDs,
		Look:          lookOf(v),
		OnScreen:      p.OnScreen,
		FilmedBy:      p.FilmedBy,
		Language:      p.Language,
		Camera:        p.Camera,
		Manner:        p.Manner,

		ReferenceMediaID: p.ReferenceMediaID,
		ReferenceStart:   p.ReferenceStart,
	}, p.Key)
	if err != nil {
		return err
	}
	p.JobID, p.State = job.ID, PartRunning
	return nil
}

// cutsOf is what the video model films for a part: its short shots when it
// was planned with them, or the whole part as one take.
func cutsOf(p Part) []generate.Scene {
	if len(p.Shots) == 0 {
		return []generate.Scene{{Prompt: p.Prompt, Seconds: p.Seconds}}
	}
	cuts := make([]generate.Scene, len(p.Shots))
	for i, shot := range p.Shots {
		cuts[i] = generate.Scene{Prompt: shot.Prompt, Seconds: shot.Seconds}
	}
	return cuts
}

// checkShots holds a part's shots to the one set of shot rules: two to five
// cuts of two to five seconds, each showing something, adding up to the part.
func checkShots(p Part) error {
	if len(p.Shots) < 2 || len(p.Shots) > scenes.MaxShots {
		return fmt.Errorf("%w: a part is cut into 2 to %d shots", ErrInvalid, scenes.MaxShots)
	}
	total := 0
	for _, shot := range p.Shots {
		runes := utf8.RuneCountInString(strings.TrimSpace(shot.Prompt))
		if runes == 0 || runes > generate.MaxShotRunes {
			return fmt.Errorf("%w: each shot needs a description of up to %d characters", ErrInvalid, generate.MaxShotRunes)
		}
		if shot.Seconds < scenes.MinShotSeconds || shot.Seconds > scenes.MaxShotSeconds {
			return fmt.Errorf("%w: each shot runs %d to %d seconds", ErrInvalid, scenes.MinShotSeconds, scenes.MaxShotSeconds)
		}
		total += shot.Seconds
	}
	if total != p.Seconds {
		return fmt.Errorf("%w: a part's shots add up to its length", ErrInvalid)
	}
	return nil
}

// lookOf is who is on camera and where, the same for every part. A video
// planned without one takes its first part's direction, so its parts still
// share one person instead of each drawing their own.
func lookOf(v Video) string {
	if v.Look != "" {
		return v.Look
	}
	for _, p := range v.Parts {
		if text := generate.SceneText(p.Prompt); text != "" {
			runes := []rune(text)
			if len(runes) > generate.MaxLookRunes {
				runes = runes[:generate.MaxLookRunes]
			}
			return strings.TrimSpace(string(runes))
		}
	}
	return ""
}

// check moves a running part on: a finished voice is lip-synced or copied in,
// a finished clip is copied in, and a failure is made again.
func (s *Service) check(ctx context.Context, v Video, p *Part) {
	voicePending := p.VoiceJobID != "" && ((p.Talk && p.JobID == "") || (!p.Talk && p.VoiceMediaID == ""))
	if voicePending {
		job, err := s.Jobs.Get(ctx, v.UserID, p.VoiceJobID)
		switch {
		case err != nil:
			slog.Warn("long video: read voice", "id", v.ID, "part", p.Position, "error", err)
		case job.Status == jobs.StatusFailed:
			slog.Warn("long video: voice failed", "id", v.ID, "part", p.Position, "attempt", p.Attempts+1, "job_id", job.ID, "reason", job.Error)
			p.Why = job.Error
			retryVoice(p, s.newKey)
			return
		case job.Status == jobs.StatusCompleted && p.Talk:
			image := p.ImageMediaID
			if image == "" {
				image = v.ImageMediaID
			}
			clip, _, err := s.Talking.Submit(ctx, v.UserID, kietools.TalkingScene{
				VoiceJobID: p.VoiceJobID, ImageMediaID: image, Look: lookOf(v), AspectRatio: v.AspectRatio, Prompt: generate.SceneText(p.Prompt),
			}, p.Key)
			if err == nil {
				p.JobID = clip.ID
			} else if k := kind(err); k == refusalPermanent || k == refusalOther {
				retryClip(p, s.newKey)
				return
			}
		case job.Status == jobs.StatusCompleted:
			source, _ := job.Result[kietools.ResultKeys[kietools.JobSpeech]].(string)
			copied, err := s.Media.AdoptAudio(ctx, v.UserID, job.ID, source, fmt.Sprintf("Part %d voice", p.Position+1))
			if err != nil {
				slog.Warn("long video: copy voice", "id", v.ID, "part", p.Position, "error", err)
				s.unsaved(v, p)
				return
			}
			p.VoiceMediaID = copied.ID
		}
	}
	if p.JobID != "" && p.MediaID == "" {
		job, err := s.Jobs.Get(ctx, v.UserID, p.JobID)
		switch {
		case err != nil:
			slog.Warn("long video: read clip", "id", v.ID, "part", p.Position, "error", err)
		case job.Status == jobs.StatusFailed:
			slog.Warn("long video: clip failed", "id", v.ID, "part", p.Position, "attempt", p.Attempts+1, "job_id", job.ID, "reason", job.Error)
			p.Why = job.Error
			if jobs.Refused(job.Error) && (p.ReferenceMediaID == "" || jobs.FaultOf(job.Error) == jobs.FaultVoice) {
				p.Attempts++
				giveUp(p)
				return
			}
			retryClip(p, s.newKey)
			return
		case job.Status == jobs.StatusCompleted:
			source, _ := job.Result["video_url"].(string)
			copied, err := s.Media.AdoptVideo(ctx, v.UserID, job.ID, source, clipName(p))
			if err != nil {
				slog.Warn("long video: copy clip", "id", v.ID, "part", p.Position, "error", err)
				s.unsaved(v, p)
				return
			}
			p.MediaID = copied.ID
			if seconds, ok := job.Result["duration_seconds"].(float64); ok && seconds > 0 {
				p.Seconds = min(generate.MaxClipSeconds, max(generate.MinClipSeconds, int(seconds+0.5)))
			}
		}
	}
	if p.Done() {
		p.State = PartCompleted
	}
}

// voiced reports whether the video has words recorded apart from its clips;
// then its clips are silent so the voices are heard. Words the video model
// says itself are part of their own clip and silence nothing.
func voiced(v Video) bool {
	for _, p := range v.Parts {
		if p.Says != "" && !p.Spoken {
			return true
		}
	}
	return false
}

// retryClip makes a failed clip again with a fresh key, so the server does not
// hand back the failed job, until the part has had its tries. Its voice is
// kept: it is paid for and nothing was wrong with it.
func retryClip(p *Part, newKey func() string) {
	if !tryAgain(p) {
		return
	}
	p.Key, p.JobID, p.MediaID = newKey(), "", ""
	// The reference is an extra the words can stand in for, so the next try
	// goes without it in case it is what the video model would not take.
	p.ReferenceMediaID, p.ReferenceStart = "", 0
}

// retryVoice makes a failed voice again with a fresh key and keeps the clip.
func retryVoice(p *Part, newKey func() string) {
	if !tryAgain(p) {
		return
	}
	p.VoiceKey, p.VoiceJobID, p.VoiceMediaID = newKey(), "", ""
	if p.Talk {
		p.Key, p.JobID, p.MediaID = newKey(), "", ""
	}
}

// tryAgain counts a failed try and reports whether the part has tries left.
func tryAgain(p *Part) bool {
	p.Attempts++
	if p.Attempts >= MaxAttempts {
		giveUp(p)
		return false
	}
	p.State, p.Message = PartPending, ""
	return true
}

// takeText is what the voice says in the take that starts at a part: its own
// words, then those of every part after it that rides on the take.
func takeText(v Video, from int) string {
	if from < 0 || from >= len(v.Parts) {
		return ""
	}
	lines := []string{v.Parts[from].Says}
	for _, p := range v.Parts[from+1:] {
		if !p.InTake {
			break
		}
		lines = append(lines, p.Says)
	}
	return strings.Join(lines, "\n")
}

// markTakes gives each run of parts heard over the pictures one voice take,
// so the voice carries across the cuts instead of starting again at each one.
// A part said to the camera keeps its own take: its lips are synced to it.
// A run that already has a voice of its own, from a video made part by part,
// is left as it was, and a part can only ride on a take that exists.
func markTakes(parts []Part) {
	for i := range parts {
		p := &parts[i]
		if p.InTake && (i == 0 || !p.voicedOver() || !parts[i-1].voicedOver()) {
			p.InTake = false
		}
		if p.InTake {
			p.VoiceMediaID = ""
		}
	}
	for i := 0; i < len(parts); {
		end := i
		for end < len(parts) && parts[end].voicedOver() {
			end++
		}
		if end == i {
			i++
			continue
		}
		fresh := true
		for _, p := range parts[i:end] {
			if p.InTake || p.VoiceMediaID != "" {
				fresh = false
			}
		}
		runes := 0
		for k := i; fresh && k < end; k++ {
			n := utf8.RuneCountInString(parts[k].Says) + 1
			if k > i && runes+n <= kietools.MaxSpeechRunes {
				parts[k].InTake = true
				runes += n
				continue
			}
			runes = n
		}
		i = end
	}
}

func giveUp(p *Part) {
	p.State, p.Message = PartFailed, msgPartGaveUp
	if p.KeptCharge() {
		p.Message = msgPartKept
		return
	}
	if why := firstSentence(p.Why); why != "" {
		p.Message = why + " Its credits were returned."
	}
}

// unsaved counts a finished clip or voice that could not be saved. It is paid
// for, so it is tried again each tick, but not for ever: a video that can never
// save its clip stops and says so, and somebody is told.
func (s *Service) unsaved(v Video, p *Part) {
	p.CopyTries++
	if p.CopyTries < MaxCopyTries {
		return
	}
	slog.Error("long video: a paid clip could not be saved", "id", v.ID, "user_id", v.UserID, "part", p.Position, "job_id", p.JobID, "voice_job_id", p.VoiceJobID)
	p.State, p.Message, p.Unsaved = PartFailed, msgUnsaved, true
}

// Trouble is what to tell the person while the video is still being made: which
// part failed, why when that is known, and whether it is being made again.
func (v Video) Trouble() string {
	if v.State != StateRunning {
		return ""
	}
	for i, p := range v.Parts {
		if p.State == PartCompleted || p.Attempts == 0 {
			continue
		}
		text := fmt.Sprintf("Part %d failed.", i+1)
		if jobs.Refused(p.Why) {
			text += " " + firstSentence(p.Why)
		}
		if p.State != PartFailed {
			text += " Trying again."
		}
		return text
	}
	return ""
}

// Fault is the upload to change before this part can be made, if that is why it failed.
func (p Part) Fault() jobs.Fault {
	if p.State != PartFailed {
		return ""
	}
	return jobs.FaultOf(p.Why)
}

// firstSentence keeps what went wrong and drops the advice after it, which
// does not fit a part of a longer video.
func firstSentence(text string) string {
	text = strings.TrimSpace(text)
	if end := strings.Index(text, ". "); end >= 0 {
		text = text[:end+1]
	}
	if utf8.RuneCountInString(text) > 120 {
		return ""
	}
	return text
}

// failedMessage tells the person which parts are missing, why when every
// missing part stopped for the same reason, and that they were not charged.
func failedMessage(v Video) string {
	var missing []string
	why, sameWhy, made := "", true, 0
	for i, p := range v.Parts {
		switch {
		case p.State == PartFailed:
			missing = append(missing, strconv.Itoa(i+1))
			reason := firstSentence(p.Why)
			if len(missing) == 1 {
				why = reason
			} else if reason != why {
				sameWhy = false
			}
		case p.Done():
			made++
		}
	}
	kept := false
	for _, p := range v.Parts {
		kept = kept || p.KeptCharge()
	}
	if kept && (made == 0 || len(missing) == 0) {
		return "The video could not be made. Something already made for it was charged, so tell us and we will return those credits."
	}
	if made == 0 || len(missing) == 0 {
		if sameWhy && why != "" {
			return "The video could not be made. " + why + " You were not charged."
		}
		return "The video could not be made. You were not charged."
	}
	names, noun := "Part "+missing[0], "part"
	if len(missing) > 1 {
		names = "Parts " + strings.Join(missing[:len(missing)-1], ", ") + " and " + missing[len(missing)-1]
		noun = "parts"
	}
	message := names + " could not be made."
	if sameWhy && why != "" {
		message += " " + why
	}
	if kept {
		return message + " The rest is on your timeline. Something already made for the missing " + noun + " was charged, so tell us and we will return those credits."
	}
	return message + " The rest is on your timeline, and you were not charged for the missing " + noun + "."
}

func clipName(p *Part) string {
	name := strings.TrimSpace(p.Prompt)
	if utf8.RuneCountInString(name) > 60 {
		name = string([]rune(name)[:60])
	}
	if name == "" {
		return fmt.Sprintf("Part %d", p.Position+1)
	}
	return name
}

// validate checks a new video from the browser: never trusted, so every field is bounded.
func validate(v *Video) error {
	if _, err := uuid.Parse(v.ProjectID); err != nil {
		return fmt.Errorf("%w: project_id must be a project id", ErrInvalid)
	}
	if len(v.Parts) == 0 || len(v.Parts) > MaxParts {
		return fmt.Errorf("%w: a long video has 1 to %d parts", ErrInvalid, MaxParts)
	}
	if utf8.RuneCountInString(v.Look) > 300 || utf8.RuneCountInString(v.Voice) > 100 {
		return fmt.Errorf("%w: look or voice is too long", ErrInvalid)
	}
	if v.ImageMediaID != "" {
		if _, err := uuid.Parse(v.ImageMediaID); err != nil {
			return fmt.Errorf("%w: image_media_id must be a media id", ErrInvalid)
		}
	}
	total := 0
	for _, p := range v.Parts {
		total += p.Seconds
	}
	if total > MaxSeconds {
		return fmt.Errorf("%w: a video is at most %d seconds", ErrInvalid, MaxSeconds)
	}
	keys := map[string]bool{}
	fresh := func(key string) string {
		if _, err := uuid.Parse(key); err != nil || keys[key] {
			key = uuid.NewString()
		}
		keys[key] = true
		return key
	}
	markTakes(v.Parts)
	for i := range v.Parts {
		p := &v.Parts[i]
		p.Position, p.Attempts, p.JobID, p.VoiceJobID, p.Message = i, 0, "", "", ""
		if p.Seconds < generate.MinClipSeconds || p.Seconds > generate.MaxClipSeconds {
			return fmt.Errorf("%w: each part runs %d to %d seconds", ErrInvalid, generate.MinClipSeconds, generate.MaxClipSeconds)
		}
		if utf8.RuneCountInString(p.Prompt) > 2500 || utf8.RuneCountInString(p.Says) > 400 {
			return fmt.Errorf("%w: a part's prompt or words are too long", ErrInvalid)
		}
		if p.PersonMediaID == "" || !p.Spoken {
			p.PersonVoiceMediaID = ""
		}
		if p.PersonMediaID == "" {
			p.PlaceMediaIDs = nil
			p.OnScreen = ""
		}
		if p.OnScreen != generate.OnScreenPerson {
			p.ReferenceMediaID, p.FilmedBy, p.Manner = "", "", ""
		}
		if p.OnScreen == "" {
			p.Camera = ""
		}
		p.Camera, p.Manner = generate.OwnWords(p.Camera), generate.OwnWords(p.Manner)
		if utf8.RuneCountInString(p.Camera) > generate.MaxWayRunes || utf8.RuneCountInString(p.Manner) > generate.MaxWayRunes {
			return fmt.Errorf("%w: a part's camera or way of talking is too long", ErrInvalid)
		}
		if !generate.KnownLanguage(p.Language) {
			return fmt.Errorf("%w: a part's language is a short name", ErrInvalid)
		}
		if !generate.KnownFilmedBy(p.FilmedBy) {
			return fmt.Errorf("%w: a part is filmed by the person or by someone else", ErrInvalid)
		}
		if p.ReferenceMediaID == "" {
			p.ReferenceStart = 0
		}
		if !(p.ReferenceStart >= 0 && p.ReferenceStart <= generate.MaxReferenceStart) {
			return fmt.Errorf("%w: a part's reference starts at 0 to %d seconds", ErrInvalid, generate.MaxReferenceStart)
		}
		switch p.OnScreen {
		case "", generate.OnScreenPerson:
		case generate.OnScreenPlace:
			if p.ImageMediaID == "" || p.ImageMediaID == p.PersonMediaID {
				return fmt.Errorf("%w: a part that shows a place needs its picture", ErrInvalid)
			}
		default:
			return fmt.Errorf("%w: a part shows the person or a place", ErrInvalid)
		}
		if len(p.PlaceMediaIDs) > generate.MaxPlacePhotos {
			return fmt.Errorf("%w: a part follows up to %d photos of its place", ErrInvalid, generate.MaxPlacePhotos)
		}
		for _, id := range append([]string{p.ImageMediaID, p.PersonMediaID, p.PersonVoiceMediaID, p.MediaID, p.VoiceMediaID, p.ReferenceMediaID}, p.PlaceMediaIDs...) {
			if id == "" {
				continue
			}
			if _, err := uuid.Parse(id); err != nil {
				return fmt.Errorf("%w: media ids must be media ids", ErrInvalid)
			}
		}
		footage := p.SourceSeconds > 0
		if footage && (p.MediaID == "" || p.Says != "" || p.TrimIn < 0 || p.TrimIn+float64(p.Seconds) > p.SourceSeconds+1) {
			return fmt.Errorf("%w: a footage part must fit inside its footage", ErrInvalid)
		}
		if p.Says == "" {
			p.Talk, p.Spoken, p.VoiceKey, p.VoiceMediaID = false, false, "", ""
		}
		if p.Spoken {
			p.Talk, p.VoiceKey, p.VoiceMediaID = true, "", ""
		}
		if !p.voicedOver() {
			p.InTake = false
		}
		if p.Talk || footage {
			p.Shots = nil
		}
		if len(p.Shots) > 0 {
			if err := checkShots(*p); err != nil {
				return err
			}
		}
		if !p.Done() {
			p.MediaID, p.VoiceMediaID = "", ""
		}
		if p.MediaID != "" {
			p.State, p.Key, p.VoiceKey = PartCompleted, "", ""
			continue
		}
		p.State, p.SourceSeconds, p.TrimIn = PartPending, 0, 0
		p.Key = fresh(p.Key)
		if p.Says != "" && !p.Spoken {
			p.VoiceKey = fresh(p.VoiceKey)
		}
	}
	switch v.AspectRatio {
	case "9:16", "16:9", "1:1":
	default:
		return fmt.Errorf("%w: aspect_ratio must be 9:16, 16:9 or 1:1", ErrInvalid)
	}
	v.State = StateRunning
	return nil
}
