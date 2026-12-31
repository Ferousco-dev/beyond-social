package longvideo

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/funds"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/google/uuid"
)

type fakeStore struct {
	videos  map[string]Video
	deleted []string
}

func (f *fakeStore) Create(_ context.Context, v Video, _ string) (Video, bool, error) {
	if v.CreatedAt.IsZero() {
		v.CreatedAt = time.Now()
	}
	v.ID = uuid.NewString()
	f.videos[v.ID] = v
	return v, true, nil
}
func (f *fakeStore) Get(_ context.Context, userID, id string) (Video, error) {
	v, ok := f.videos[id]
	if !ok || v.UserID != userID {
		return Video{}, ErrNotFound
	}
	return v, nil
}
func (f *fakeStore) Claim(context.Context, int, time.Duration) ([]Video, error) { return nil, nil }
func (f *fakeStore) Save(_ context.Context, v Video, _ time.Duration) error {
	f.videos[v.ID] = v
	return nil
}
func (f *fakeStore) Recent(context.Context, string, time.Time, int) ([]Video, error) { return nil, nil }
func (f *fakeStore) Delete(_ context.Context, _, id string) error {
	f.deleted = append(f.deleted, id)
	delete(f.videos, id)
	return nil
}

// world stands in for the job, clip, voice and media services.
type world struct {
	jobs     map[string]jobs.Job
	keys     map[string]string
	refuse   error
	noSave   bool
	scenes   []generate.Request
	voices   int
	talks    int
	talked   []kietools.TalkingScene
	ready    int
	failed   int
	adopted  int
	keysUsed []string
	spoken   []string
}

func newWorld() *world { return &world{jobs: map[string]jobs.Job{}, keys: map[string]string{}} }

func (w *world) submit(key, jobType string) (jobs.Job, bool, error) {
	if id, ok := w.keys[key]; ok {
		return w.jobs[id], false, nil
	}
	if w.refuse != nil {
		if errors.Is(w.refuse, credits.ErrInsufficient) {
			unpaid := jobs.Job{ID: uuid.NewString(), Type: jobType, Status: jobs.StatusFailed}
			w.jobs[unpaid.ID], w.keys[key] = unpaid, unpaid.ID
		}
		return jobs.Job{}, false, w.refuse
	}
	w.keysUsed = append(w.keysUsed, key)
	job := jobs.Job{ID: uuid.NewString(), Type: jobType, Status: jobs.StatusRunning}
	w.jobs[job.ID], w.keys[key] = job, job.ID
	return job, true, nil
}

type fakeScenes struct{ w *world }

func (f fakeScenes) Submit(_ context.Context, _ string, r generate.Request, key string) (jobs.Job, bool, error) {
	job, isNew, err := f.w.submit(key, generate.JobType)
	if err == nil && isNew {
		f.w.scenes = append(f.w.scenes, r)
	}
	return job, isNew, err
}

type fakeVoices struct{ w *world }

func (f fakeVoices) Submit(_ context.Context, _, jobType string, args map[string]any, key string) (jobs.Job, bool, error) {
	f.w.voices++
	text, _ := args["text"].(string)
	f.w.spoken = append(f.w.spoken, text)
	return f.w.submit(key, jobType)
}

type fakeTalking struct{ w *world }

func (f fakeTalking) Submit(_ context.Context, _ string, in kietools.TalkingScene, key string) (jobs.Job, bool, error) {
	if f.w.jobs[in.VoiceJobID].Status != jobs.StatusCompleted {
		return jobs.Job{}, false, kietools.ErrVoiceNotReady
	}
	f.w.talks++
	f.w.talked = append(f.w.talked, in)
	return f.w.submit(key, kietools.JobTalk)
}

type fakeJobs struct{ w *world }

func (f fakeJobs) Get(_ context.Context, _, id string) (jobs.Job, error) {
	job, ok := f.w.jobs[id]
	if !ok {
		return jobs.Job{}, jobs.ErrNotFound
	}
	return job, nil
}

type fakeMedia struct{ w *world }

func (f fakeMedia) AdoptVideo(_ context.Context, _, jobID, _, name string) (media.Descriptor, error) {
	if f.w.noSave {
		return media.Descriptor{}, errors.New("storage refused the file")
	}
	f.w.adopted++
	return media.Descriptor{ID: "media-" + jobID, Name: name}, nil
}
func (f fakeMedia) AdoptAudio(_ context.Context, _, jobID, _, name string) (media.Descriptor, error) {
	return media.Descriptor{ID: "voice-" + jobID, Name: name}, nil
}

type fakeNotifier struct{ w *world }

func (f fakeNotifier) ProjectReady(string, string)  { f.w.ready++ }
func (f fakeNotifier) ProjectFailed(string, string) { f.w.failed++ }

func (w *world) finish(id string, status jobs.Status) {
	job := w.jobs[id]
	job.Status = status
	job.Result = map[string]any{"video_url": "https://example.com/v.mp4", "audio_url": "https://example.com/a.mp3", "duration_seconds": 7.6}
	w.jobs[id] = job
}

func setup() (*Service, *fakeStore, *world) {
	w := newWorld()
	store := &fakeStore{videos: map[string]Video{}}
	return &Service{
		Store: store, Scenes: fakeScenes{w}, Voices: fakeVoices{w}, Talking: fakeTalking{w},
		Jobs: fakeJobs{w}, Media: fakeMedia{w}, Notifier: fakeNotifier{w},
	}, store, w
}

func video(parts ...Part) Video {
	return Video{UserID: "user-1", ProjectID: uuid.NewString(), AspectRatio: "9:16", Sound: true, NotifyEmail: true, Parts: parts}
}

func silent(n int) []Part {
	parts := make([]Part, n)
	for i := range parts {
		parts[i] = Part{Prompt: fmt.Sprintf("Shot %d", i+1), Seconds: 5}
	}
	return parts
}

// run takes steps like the worker until the video settles or the limit is hit.
func run(t *testing.T, s *Service, store *fakeStore, id string, w *world, each func()) Video {
	t.Helper()
	for range 40 {
		v := store.videos[id]
		if v.State == StateCompleted || v.State == StateFailed {
			return v
		}
		if each != nil {
			each()
		}
		s.Handle(context.Background(), v)
	}
	return store.videos[id]
}

func finishAll(w *world) func() {
	return func() {
		for id, job := range w.jobs {
			if job.Status == jobs.StatusRunning {
				w.finish(id, jobs.StatusCompleted)
			}
		}
	}
}

func TestALongVideoIsMadeOnTheServerThreePartsAtATimeAndEmailsOnceDone(t *testing.T) {
	s, store, w := setup()
	created, isNew, err := s.Create(context.Background(), video(silent(5)...), "k1")
	if err != nil || !isNew {
		t.Fatalf("create: %v", err)
	}
	if running := countState(created, PartRunning); running != MaxInFlight {
		t.Fatalf("%d parts started at once, want %d", running, MaxInFlight)
	}
	done := run(t, s, store, created.ID, w, finishAll(w))
	if done.State != StateCompleted || done.Progress() != 100 {
		t.Fatalf("video ended %s at %d%%", done.State, done.Progress())
	}
	if w.ready != 1 || w.failed != 0 {
		t.Fatalf("ready emails %d, failed emails %d; want exactly one ready email", w.ready, w.failed)
	}
	if len(w.scenes) != 5 || !w.scenes[0].Sound {
		t.Fatalf("%d clips made, first with sound %v", len(w.scenes), w.scenes[0].Sound)
	}
	s.Handle(context.Background(), done)
	if w.ready != 1 {
		t.Fatalf("a finished video emailed again when looked at again: %d emails", w.ready)
	}
	if done.Parts[0].Seconds != 8 {
		t.Fatalf("part length %d, want the real clip length rounded to 8", done.Parts[0].Seconds)
	}
}

func TestAFailedPartIsQuietlyMadeAgainWithAFreshKey(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(1)...), "k1")
	if err != nil {
		t.Fatal(err)
	}
	first := created.Parts[0].JobID
	w.finish(first, jobs.StatusFailed)
	s.Handle(context.Background(), store.videos[created.ID])
	again := store.videos[created.ID]
	if again.State != StateRunning || again.Parts[0].State != PartRunning || again.Parts[0].JobID == first {
		t.Fatalf("after one failure: video %s, part %s, same job %v", again.State, again.Parts[0].State, again.Parts[0].JobID == first)
	}
	if again.Parts[0].Message != "" {
		t.Fatalf("a retried part showed a message: %q", again.Parts[0].Message)
	}
	if len(w.keysUsed) != 2 || w.keysUsed[0] == w.keysUsed[1] {
		t.Fatalf("keys used %v, want two different keys", w.keysUsed)
	}
	done := run(t, s, store, created.ID, w, finishAll(w))
	if done.State != StateCompleted || w.ready != 1 {
		t.Fatalf("video ended %s with %d ready emails", done.State, w.ready)
	}
}

func TestAPartThatKeepsFailingGivesUpAndTheVideoSaysSoOnce(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(2)...), "k1")
	if err != nil {
		t.Fatal(err)
	}
	failSecond := func() {
		v := store.videos[created.ID]
		for _, p := range v.Parts {
			if p.JobID == "" || w.jobs[p.JobID].Status != jobs.StatusRunning {
				continue
			}
			if p.Position == 1 {
				w.finish(p.JobID, jobs.StatusFailed)
			} else {
				w.finish(p.JobID, jobs.StatusCompleted)
			}
		}
	}
	done := run(t, s, store, created.ID, w, failSecond)
	if done.State != StateFailed || done.Parts[1].State != PartFailed || done.Parts[1].Attempts != MaxAttempts {
		t.Fatalf("video %s, part %s after %d tries", done.State, done.Parts[1].State, done.Parts[1].Attempts)
	}
	if done.Parts[0].State != PartCompleted {
		t.Fatalf("the good part is %s", done.Parts[0].State)
	}
	if w.failed != 1 || w.ready != 0 {
		t.Fatalf("failed emails %d, ready emails %d; want one failed email", w.failed, w.ready)
	}
}

func TestWordsHeardOverPicturesAndSaidToTheCameraBothFinish(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(
		Part{Prompt: "Kitchen", Seconds: 5, Says: "Look at this light."},
		Part{Prompt: "Part 2 of 2 of one continuous video: the end.\nAgent at the door", Seconds: 5, Says: "Welcome home.", Talk: true},
	), "k1")
	if err != nil {
		t.Fatal(err)
	}
	if w.voices != 2 || len(w.scenes) != 1 || w.scenes[0].Sound {
		t.Fatalf("voices %d, clips %d; the voiced-over clip must start silent beside its voice", w.voices, len(w.scenes))
	}
	if created.Parts[1].JobID != "" {
		t.Fatal("a talking part started its face before its voice was ready")
	}
	done := run(t, s, store, created.ID, w, finishAll(w))
	if done.State != StateCompleted || w.talks != 1 {
		t.Fatalf("video %s after %d lip-syncs", done.State, w.talks)
	}
	if got := w.talked[0].Prompt; got != "Agent at the door" {
		t.Fatalf("a talking part is told only what the camera sees, got %q", got)
	}
	if done.Parts[0].VoiceMediaID == "" || done.Parts[0].MediaID == "" || done.Parts[1].MediaID == "" {
		t.Fatalf("parts missing files: %+v", done.Parts)
	}
}

func TestOutOfCreditsPausesThenCarriesOnAfterATopUp(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(4)...), "k1")
	if err != nil {
		t.Fatal(err)
	}
	finishAll(w)()
	w.refuse = credits.ErrInsufficient
	s.Handle(context.Background(), store.videos[created.ID])
	paused := store.videos[created.ID]
	if paused.State != StatePaused || paused.Message != msgOutOfCredits {
		t.Fatalf("video %s %q, want paused for credits", paused.State, paused.Message)
	}
	if paused.Parts[3].State != PartPending || paused.Parts[3].Attempts != 0 {
		t.Fatalf("a part waiting on credits was counted as a failure: %+v", paused.Parts[3])
	}
	for range 12 {
		s.Handle(context.Background(), store.videos[created.ID])
	}
	waiting := store.videos[created.ID]
	if waiting.State != StatePaused || waiting.Parts[3].State != PartPending || waiting.Parts[3].Attempts != 0 {
		t.Fatalf("waiting for a top up wore the video out: %s, part %+v", waiting.State, waiting.Parts[3])
	}
	w.refuse = nil
	done := run(t, s, store, created.ID, w, finishAll(w))
	if done.State != StateCompleted {
		t.Fatalf("after a top up the video ended %s", done.State)
	}
}

func TestNoCreditsForTheFirstPartSavesNothingAndSaysWhy(t *testing.T) {
	s, store, w := setup()
	w.refuse = credits.ErrInsufficient
	if _, _, err := s.Create(context.Background(), video(silent(3)...), "k1"); !errors.Is(err, credits.ErrInsufficient) {
		t.Fatalf("create returned %v, want not enough credits", err)
	}
	if len(store.videos) != 0 || len(store.deleted) != 1 {
		t.Fatalf("%d videos kept, %d removed", len(store.videos), len(store.deleted))
	}
	w.refuse = generate.ErrTooManyBusy
	created, _, err := s.Create(context.Background(), video(silent(3)...), "k2")
	if err != nil || created.State != StateRunning {
		t.Fatalf("a video waiting for a free slot was refused: %v", err)
	}
}

func TestFootagePartsArriveReadyAndAreNeverMade(t *testing.T) {
	s, store, w := setup()
	footage := Part{Prompt: "Your own footage", Seconds: 14, MediaID: uuid.NewString(), SourceSeconds: 40, TrimIn: 14}
	created, _, err := s.Create(context.Background(), video(footage, Part{Prompt: "Garden", Seconds: 5}), "k1")
	if err != nil {
		t.Fatal(err)
	}
	if created.Parts[0].State != PartCompleted || len(w.scenes) != 1 {
		t.Fatalf("footage part %s, clips made %d", created.Parts[0].State, len(w.scenes))
	}
	if done := run(t, s, store, created.ID, w, finishAll(w)); done.State != StateCompleted || w.adopted != 1 {
		t.Fatalf("video %s, clips copied %d", done.State, w.adopted)
	}
}

func TestTheBrowserCannotSendABadVideo(t *testing.T) {
	s, _, _ := setup()
	good := func() Video { return video(silent(1)...) }
	cases := map[string]func(v *Video){
		"no parts":       func(v *Video) { v.Parts = nil },
		"too many parts": func(v *Video) { v.Parts = silent(MaxParts + 1) },
		"over three minutes": func(v *Video) {
			v.Parts = silent(MaxSeconds/generate.MaxClipSeconds + 1)
			for i := range v.Parts {
				v.Parts[i].Seconds = generate.MaxClipSeconds
			}
		},
		"a part too long":  func(v *Video) { v.Parts[0].Seconds = 16 },
		"a part too short": func(v *Video) { v.Parts[0].Seconds = 2 },
		"a bad project":    func(v *Video) { v.ProjectID = "x" },
		"a bad ratio":      func(v *Video) { v.AspectRatio = "4:3" },
		"a bad image":      func(v *Video) { v.Parts[0].ImageMediaID = "../x" },
		"shots that do not add up": func(v *Video) {
			v.Parts[0] = Part{Prompt: "x", Seconds: 10, Shots: []Shot{{Prompt: "a", Seconds: 4}, {Prompt: "b", Seconds: 4}}}
		},
		"a shot held too long": func(v *Video) {
			v.Parts[0] = Part{Prompt: "x", Seconds: 10, Shots: []Shot{{Prompt: "a", Seconds: 8}, {Prompt: "b", Seconds: 2}}}
		},
		"a shot too short to read": func(v *Video) {
			v.Parts[0] = Part{Prompt: "x", Seconds: 6, Shots: []Shot{{Prompt: "a", Seconds: 1}, {Prompt: "b", Seconds: 5}}}
		},
		"a single shot": func(v *Video) {
			v.Parts[0] = Part{Prompt: "x", Seconds: 5, Shots: []Shot{{Prompt: "a", Seconds: 5}}}
		},
		"a shot with nothing to show": func(v *Video) {
			v.Parts[0] = Part{Prompt: "x", Seconds: 6, Shots: []Shot{{Prompt: " ", Seconds: 3}, {Prompt: "b", Seconds: 3}}}
		},
		"a shot with too many words": func(v *Video) {
			v.Parts[0] = Part{Prompt: "x", Seconds: 6, Shots: []Shot{{Prompt: strings.Repeat("a", 501), Seconds: 3}, {Prompt: "b", Seconds: 3}}}
		},
		"footage past its end": func(v *Video) {
			v.Parts = append(v.Parts, Part{Seconds: 10, MediaID: uuid.NewString(), SourceSeconds: 12, TrimIn: 8})
		},
	}
	for name, spoil := range cases {
		v := good()
		spoil(&v)
		if _, _, err := s.Create(context.Background(), v, "k"); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s: got %v, want invalid", name, err)
		}
	}
}

func TestAVideoHandedOverMidwayKeepsWhatIsDoneAndReusesTheBrowsersKeys(t *testing.T) {
	s, store, w := setup()
	started, _, _ := w.submit("11111111-1111-4111-8111-111111111111", generate.JobType)
	done := uuid.NewString()
	created, _, err := s.Create(context.Background(), video(
		Part{Prompt: "Kitchen", Seconds: 5, MediaID: done},
		Part{Prompt: "Garden", Seconds: 5, Key: "11111111-1111-4111-8111-111111111111"},
		Part{Prompt: "Pool", Seconds: 5, Key: "11111111-1111-4111-8111-111111111111"},
		Part{Prompt: "Hall", Seconds: 5, Says: "Welcome.", MediaID: uuid.NewString()},
	), "k1")
	if err != nil {
		t.Fatal(err)
	}
	if created.Parts[0].State != PartCompleted || created.Parts[0].MediaID != done {
		t.Fatalf("a finished part was made again: %+v", created.Parts[0])
	}
	if created.Parts[1].JobID != started.ID {
		t.Fatal("the part the browser already started was paid for again")
	}
	if created.Parts[2].Key == created.Parts[1].Key {
		t.Fatal("two parts shared one key, so one would never be made")
	}
	if created.Parts[3].State == PartCompleted {
		t.Fatal("a part missing its voice counted as done")
	}
	if done := run(t, s, store, created.ID, w, finishAll(w)); done.State != StateCompleted {
		t.Fatalf("video ended %s", done.State)
	}
}

func countState(v Video, state PartState) int {
	n := 0
	for _, p := range v.Parts {
		if p.State == state {
			n++
		}
	}
	return n
}

func TestALeaseOutlastsOneStep(t *testing.T) {
	if Lease <= StepTimeout {
		t.Fatalf("lease %s must outlast a step %s, or two workers could step one video", Lease, StepTimeout)
	}
}

func TestEveryPartOfAVideoWithoutALookSharesOnePerson(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(4)...), "k-look")
	if err != nil {
		t.Fatal(err)
	}
	run(t, s, store, created.ID, w, finishAll(w))
	if len(w.scenes) != 4 {
		t.Fatalf("%d clips made", len(w.scenes))
	}
	for _, scene := range w.scenes {
		if scene.Look != "Shot 1" {
			t.Fatalf("every part follows the first part's direction, got look %q", scene.Look)
		}
	}
}

func TestAVideosOwnLookIsKept(t *testing.T) {
	v := video(silent(2)...)
	v.Look = "Ada, early 30s, sunny bakery"
	if got := lookOf(v); got != v.Look {
		t.Fatalf("look = %q", got)
	}
	v.Look = ""
	v.Parts[0].Prompt = "Part 1 of 2 of one continuous video: the start.\nAda in a sunny bakery"
	if got := lookOf(v); got != "Ada in a sunny bakery" {
		t.Fatalf("the look is drawn from the scene, not the part's place in the video: %q", got)
	}
	v.Parts[0].Prompt = strings.Repeat("a", generate.MaxLookRunes+50)
	if got := lookOf(v); len([]rune(got)) != generate.MaxLookRunes {
		t.Fatalf("a long first direction is cut to the look's limit, got %d", len([]rune(got)))
	}
}

func TestAPartPlannedAsShortShotsIsFilmedAsThoseCuts(t *testing.T) {
	s, store, w := setup()
	cut := Part{Prompt: "Bread being made", Seconds: 12, Shots: []Shot{
		{Prompt: "Hands fold the dough", Seconds: 4}, {Prompt: "The loaf slides into the oven", Seconds: 3}, {Prompt: "Steam rises from a torn crust", Seconds: 5},
	}}
	created, _, err := s.Create(context.Background(), video(cut, Part{Prompt: "The shop front", Seconds: 5}), "k-cuts")
	if err != nil {
		t.Fatal(err)
	}
	run(t, s, store, created.ID, w, finishAll(w))
	if len(w.scenes) != 2 {
		t.Fatalf("%d clips made, want 2", len(w.scenes))
	}
	got := w.scenes[0].Scenes
	if len(got) != 3 || got[0].Seconds != 4 || got[1].Seconds != 3 || got[2].Seconds != 5 || got[1].Prompt != "The loaf slides into the oven" {
		t.Fatalf("the part was not sent as its three cuts: %+v", got)
	}
	if w.scenes[0].TotalSeconds() != 12 {
		t.Fatalf("the cuts are charged as %ds, want the part's 12", w.scenes[0].TotalSeconds())
	}
	if one := w.scenes[1].Scenes; len(one) != 1 || one[0].Seconds != 5 {
		t.Fatalf("a part with no shots is one take: %+v", one)
	}
}

func TestAPartSaidToTheCameraOrFromFootageNeverCarriesShots(t *testing.T) {
	s, _, _ := setup()
	shots := []Shot{{Prompt: "a", Seconds: 3}, {Prompt: "b", Seconds: 3}}
	talking := Part{Prompt: "She talks", Seconds: 6, Says: "Hello there.", Talk: true, Shots: shots}
	footage := Part{Prompt: "Footage", Seconds: 6, MediaID: uuid.NewString(), SourceSeconds: 6, Shots: shots}
	created, _, err := s.Create(context.Background(), video(talking, footage), "k-one-take")
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range created.Parts {
		if len(p.Shots) != 0 {
			t.Fatalf("part %d keeps shots it cannot use: %+v", p.Position, p.Shots)
		}
	}
}

func TestAFailedVideoSaysWhichPartsAreMissingAndWhy(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(3)...), "k-why")
	if err != nil {
		t.Fatal(err)
	}
	slowFirstTwo := func() {
		v := store.videos[created.ID]
		for _, p := range v.Parts {
			if p.JobID == "" || w.jobs[p.JobID].Status != jobs.StatusRunning {
				continue
			}
			if p.Position == 2 {
				w.finish(p.JobID, jobs.StatusCompleted)
				continue
			}
			job := w.jobs[p.JobID]
			job.Status, job.Error = jobs.StatusFailed, "The video took too long to generate. Please try again."
			w.jobs[p.JobID] = job
		}
	}
	done := run(t, s, store, created.ID, w, slowFirstTwo)
	want := "Parts 1 and 2 could not be made. The video took too long to generate. The rest is on your timeline, and you were not charged for the missing parts."
	if done.State != StateFailed || done.Message != want {
		t.Fatalf("video %s says %q, want %q", done.State, done.Message, want)
	}
	if got := done.Parts[0].Message; got != "The video took too long to generate. Its credits were returned." {
		t.Fatalf("the part does not say why it stopped: %q", got)
	}
	if done.Parts[2].Message != "" {
		t.Fatalf("a finished part carries a fault note: %q", done.Parts[2].Message)
	}
}

func TestTheFailureMessageNamesOnePartAndStaysShort(t *testing.T) {
	one := Video{Parts: []Part{{State: PartCompleted, MediaID: "m"}, {State: PartFailed}}}
	if got := failedMessage(one); got != "Part 2 could not be made. The rest is on your timeline, and you were not charged for the missing part." {
		t.Fatalf("one missing part: %q", got)
	}
	all := Video{Parts: make([]Part, MaxParts)}
	for i := range all.Parts {
		all.Parts[i] = Part{State: PartFailed, Why: strings.Repeat("x", 400)}
	}
	if got := failedMessage(all); len([]rune(got)) > 300 || !strings.HasSuffix(got, "You were not charged.") {
		t.Fatalf("no part made (%d characters): %q", len([]rune(got)), got)
	}
}

func over(says ...string) []Part {
	parts := make([]Part, len(says))
	for i, text := range says {
		parts[i] = Part{Prompt: fmt.Sprintf("Shot %d", i+1), Seconds: 5, Says: text}
	}
	return parts
}

func TestPartsHeardOverThePicturesShareOneVoiceTake(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(over("Meet Ada.", "She bakes at dawn.", "Come by.")...), "k-take")
	if err != nil {
		t.Fatal(err)
	}
	done := run(t, s, store, created.ID, w, finishAll(w))
	if done.State != StateCompleted {
		t.Fatalf("video %s: %s", done.State, done.Message)
	}
	if len(w.spoken) != 1 || w.spoken[0] != "Meet Ada.\nShe bakes at dawn.\nCome by." {
		t.Fatalf("one take says every line in order, got %q", w.spoken)
	}
	if done.Parts[0].VoiceMediaID == "" || done.Parts[0].InTake || !done.Parts[1].InTake || !done.Parts[2].InTake || done.Parts[1].VoiceMediaID != "" {
		t.Fatalf("the first part holds the take and the rest ride on it: %+v", done.Parts)
	}
}

func TestAPartSaidToTheCameraBreaksTheTake(t *testing.T) {
	s, store, w := setup()
	parts := over("One.", "Two.", "Three.", "Four.")
	parts[1].Talk = true
	created, _, err := s.Create(context.Background(), video(parts...), "k-break")
	if err != nil {
		t.Fatal(err)
	}
	done := run(t, s, store, created.ID, w, finishAll(w))
	if done.State != StateCompleted {
		t.Fatalf("video %s: %s", done.State, done.Message)
	}
	sort.Strings(w.spoken)
	if got := strings.Join(w.spoken, "|"); got != "One.|Three.\nFour.|Two." {
		t.Fatalf("lip-synced words keep their own take, the rest share: %q", got)
	}
}

func TestATakeNeverOutgrowsWhatTheVoiceCanSay(t *testing.T) {
	says := make([]string, MaxParts)
	for i := range says {
		says[i] = strings.Repeat("a", 400)
	}
	v := video(over(says...)...)
	if err := validate(&v); err != nil {
		t.Fatal(err)
	}
	leads := 0
	for i, p := range v.Parts {
		if p.InTake {
			continue
		}
		leads++
		if n := utf8.RuneCountInString(takeText(v, i)); n > kietools.MaxSpeechRunes {
			t.Fatalf("the take from part %d is %d characters", i+1, n)
		}
	}
	if leads != 2 {
		t.Fatalf("%d takes, want the fewest that fit: 2", leads)
	}
}

func TestAClipMadeAgainKeepsItsFinishedVoice(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(over("Meet Ada.", "Come by.")...), "k-keep")
	if err != nil {
		t.Fatal(err)
	}
	failedOnce := false
	each := func() {
		v := store.videos[created.ID]
		lead := v.Parts[0]
		for jobID, job := range w.jobs {
			if job.Status != jobs.StatusRunning {
				continue
			}
			if jobID == lead.JobID && lead.VoiceMediaID != "" && !failedOnce {
				failedOnce = true
				w.finish(jobID, jobs.StatusFailed)
				continue
			}
			if jobID == lead.JobID && lead.VoiceMediaID == "" {
				continue
			}
			w.finish(jobID, jobs.StatusCompleted)
		}
	}
	done := run(t, s, store, created.ID, w, each)
	if done.State != StateCompleted || !failedOnce {
		t.Fatalf("video %s, clip failed once: %v", done.State, failedOnce)
	}
	if w.voices != 1 {
		t.Fatalf("the voice was recorded %d times; a remade clip keeps the take it has", w.voices)
	}
}

func TestAVideoHandedBackKeepsItsTakesAndNeverMixesOldVoices(t *testing.T) {
	id := uuid.NewString
	resumed := video(over("One.", "Two.")...)
	resumed.Parts[0].MediaID, resumed.Parts[0].VoiceMediaID = id(), id()
	resumed.Parts[1].InTake = true
	if err := validate(&resumed); err != nil {
		t.Fatal(err)
	}
	if !resumed.Parts[1].InTake || resumed.Parts[0].State != PartCompleted {
		t.Fatalf("a part riding on a finished take must not record its words again: %+v", resumed.Parts)
	}
	old := video(over("One.", "Two.")...)
	old.Parts[0].MediaID, old.Parts[0].VoiceMediaID = id(), id()
	if err := validate(&old); err != nil {
		t.Fatal(err)
	}
	if old.Parts[1].InTake {
		t.Fatal("a part whose neighbour was voiced alone would lose its words")
	}
	forged := video(over("One.", "Two.")...)
	forged.Parts[0].Talk, forged.Parts[1].InTake = true, true
	if err := validate(&forged); err != nil {
		t.Fatal(err)
	}
	if forged.Parts[1].InTake {
		t.Fatal("a part cannot ride on a take that does not exist")
	}
}

func TestAFailedClipIsMadeAgainWithoutPayingForItsFinishedVoiceAgain(t *testing.T) {
	for name, talk := range map[string]bool{"heard over the pictures": false, "said to the camera": true} {
		t.Run(name, func(t *testing.T) {
			s, store, w := setup()
			created, _, err := s.Create(context.Background(), video(Part{Prompt: "Kitchen", Seconds: 5, Says: "Look at this light.", Talk: talk}), "k1")
			if err != nil {
				t.Fatal(err)
			}
			w.finish(created.Parts[0].VoiceJobID, jobs.StatusCompleted)
			s.Handle(context.Background(), store.videos[created.ID])
			clip := store.videos[created.ID].Parts[0].JobID
			if clip == "" {
				t.Fatal("the clip did not start")
			}
			w.finish(clip, jobs.StatusFailed)
			s.Handle(context.Background(), store.videos[created.ID])

			done := run(t, s, store, created.ID, w, finishAll(w))
			if done.State != StateCompleted {
				t.Fatalf("video %s", done.State)
			}
			if w.voices != 1 {
				t.Fatalf("the voice was made %d times; a failed clip must reuse the finished voice", w.voices)
			}
		})
	}
}

func TestAVideoPausedForDaysStopsSoALaterTopUpIsNotSpentOnIt(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(4)...), "k1")
	if err != nil {
		t.Fatal(err)
	}
	finishAll(w)()
	w.refuse = credits.ErrInsufficient
	s.Handle(context.Background(), store.videos[created.ID])
	if got := store.videos[created.ID].State; got != StatePaused {
		t.Fatalf("video %s, want paused", got)
	}

	s.Now = func() time.Time { return created.CreatedAt.Add(PausedGiveUpAfter + time.Hour) }
	w.refuse = nil
	started := len(w.scenes)
	s.Handle(context.Background(), store.videos[created.ID])
	stopped := store.videos[created.ID]
	if stopped.State != StateFailed || stopped.Message != msgWaitedTooLong {
		t.Fatalf("video %s %q, want stopped after waiting too long", stopped.State, stopped.Message)
	}
	if len(w.scenes) != started {
		t.Fatalf("a top-up after the wait started %d old parts", len(w.scenes)-started)
	}
}

func TestATourMakesOnlyThePresenterTalkingNeverAClipOfThePlace(t *testing.T) {
	s, store, w := setup()
	face, home := uuid.NewString(), uuid.NewString()
	tour := video(
		Part{Prompt: "Your own footage", Seconds: 14, MediaID: home, SourceSeconds: 28},
		Part{Prompt: "Your own footage", Seconds: 14, MediaID: home, SourceSeconds: 28, TrimIn: 14},
		Part{Prompt: "Talking to the camera", Seconds: 14, Says: "Welcome in. This is the hallway.", Talk: true, ImageMediaID: face},
		Part{Prompt: "Talking to the camera", Seconds: 14, Says: "And here is the kitchen.", Talk: true, ImageMediaID: face},
	)
	tour.Sound, tour.ImageMediaID = false, face
	created, _, err := s.Create(context.Background(), tour, uuid.NewString())
	if err != nil {
		t.Fatal(err)
	}
	done := run(t, s, store, created.ID, w, finishAll(w))
	if done.State != StateCompleted {
		t.Fatalf("state = %s: %+v", done.State, done.Parts)
	}
	if len(w.scenes) != 0 {
		t.Fatalf("%d clips were drawn; the person's own video must play as it is", len(w.scenes))
	}
	if w.voices != 2 || w.talks != 2 {
		t.Fatalf("voices = %d, talks = %d, want one of each for both talking parts", w.voices, w.talks)
	}
	for _, talk := range w.talked {
		if talk.ImageMediaID != face {
			t.Fatalf("the talking part used %q, not the person's photo", talk.ImageMediaID)
		}
	}
	if done.Parts[0].MediaID != home || done.Parts[1].TrimIn != 14 {
		t.Fatalf("the footage was changed: %+v", done.Parts[:2])
	}
}

func TestAPickedPersonGoesWithEveryPartEvenOneThatShowsAProduct(t *testing.T) {
	s, store, w := setup()
	ada, soap := "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10", "1b7d0c52-6a3e-4f0b-8d2c-9e4a7f3b5c21"
	created, _, err := s.Create(context.Background(), video(
		Part{Prompt: "Ada says hello", Seconds: 5, ImageMediaID: ada, PersonMediaID: ada},
		Part{Prompt: "The soap on a shelf", Seconds: 5, ImageMediaID: soap, PersonMediaID: ada},
	), "k-person")
	if err != nil {
		t.Fatal(err)
	}
	run(t, s, store, created.ID, w, finishAll(w))
	if len(w.scenes) != 2 {
		t.Fatalf("%d clips made, want 2", len(w.scenes))
	}
	for i, scene := range w.scenes {
		if scene.PersonMediaID != ada {
			t.Fatalf("part %d was made without the picked person: %+v", i+1, scene)
		}
	}
	if w.scenes[1].ImageMediaID != soap {
		t.Fatalf("the product part still shows its product: %+v", w.scenes[1])
	}
	bad := video(Part{Prompt: "x", Seconds: 5, PersonMediaID: "not-an-id"})
	if _, _, err := s.Create(context.Background(), bad, "k-bad-person"); err == nil {
		t.Fatal("a picked person that is not a media id was accepted")
	}
}

func TestWordsTheVideoModelSaysAreFilmedWithSoundAndNeverSentToTheVoiceOrThePhoto(t *testing.T) {
	s, store, w := setup()
	ada := "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10"
	created, _, err := s.Create(context.Background(), video(
		Part{Prompt: "Ada at her desk", Seconds: 8, Says: "Can't focus at home?  Try this.", Spoken: true, PersonMediaID: ada, VoiceKey: uuid.NewString()},
		Part{Prompt: "Ada puts her phone in a drawer", Seconds: 7, Says: "Put your phone away.", Spoken: true, PersonMediaID: ada},
		Part{Prompt: "The tidy desk", Seconds: 5},
	), "k-spoken")
	if err != nil {
		t.Fatal(err)
	}
	done := run(t, s, store, created.ID, w, finishAll(w))
	if done.State != StateCompleted {
		t.Fatalf("video %s: %+v", done.State, done.Parts)
	}
	if w.voices != 0 || w.talks != 0 {
		t.Fatalf("%d voices recorded and %d photos lip-synced; a spoken part is filmed, nothing else", w.voices, w.talks)
	}
	if len(w.scenes) != 3 {
		t.Fatalf("%d clips made, want 3", len(w.scenes))
	}
	byPrompt := map[string]generate.Request{}
	for _, scene := range w.scenes {
		byPrompt[scene.Scenes[0].Prompt] = scene
	}
	first, ok := byPrompt["Ada at her desk\nSays: Can't focus at home? Try this."]
	if !ok {
		t.Fatalf("the first part was not filmed with its own words: %+v", w.scenes)
	}
	if !first.Sound || first.PersonMediaID != ada || len(first.Scenes) != 1 || first.Scenes[0].Seconds != 8 {
		t.Fatalf("a spoken part is one take with the sound on and the person kept: %+v", first)
	}
	if _, ok := byPrompt["Ada puts her phone in a drawer\nSays: Put your phone away."]; !ok {
		t.Fatalf("each spoken part carries only its own words: %+v", w.scenes)
	}
	if quiet := byPrompt["The tidy desk"]; !quiet.Sound {
		t.Fatal("a part with no words went silent beside parts that speak in their own clips")
	}
	for _, p := range done.Parts {
		if p.VoiceMediaID != "" || p.VoiceJobID != "" || p.VoiceKey != "" {
			t.Fatalf("a spoken part kept a voice of its own: %+v", p)
		}
	}
	if !done.Parts[0].Talk || done.Parts[2].Spoken {
		t.Fatalf("a spoken part is marked as talking and a part with no words is not spoken: %+v", done.Parts)
	}
}

func TestAPickedPersonsVoiceGoesWithEveryPartTheySpeakInAndNoOther(t *testing.T) {
	s, store, w := setup()
	ada, voice := "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10", "3c5e7a91-0b2d-4e6f-8a1c-5d7e9f0b2c43"
	created, _, err := s.Create(context.Background(), video(
		Part{Prompt: "Ada at her desk", Seconds: 8, Says: "Try this.", Spoken: true, PersonMediaID: ada, PersonVoiceMediaID: voice},
		Part{Prompt: "Ada by the window", Seconds: 7, Says: "And this.", Spoken: true, PersonMediaID: ada, PersonVoiceMediaID: voice},
		Part{Prompt: "The tidy desk", Seconds: 5, PersonMediaID: ada, PersonVoiceMediaID: voice},
		Part{Prompt: "A street", Seconds: 5, Says: "No one is picked here.", Spoken: true, PersonVoiceMediaID: voice},
	), "k-voice")
	if err != nil {
		t.Fatal(err)
	}
	run(t, s, store, created.ID, w, finishAll(w))
	if len(w.scenes) != 4 {
		t.Fatalf("%d clips made, want 4", len(w.scenes))
	}
	for _, scene := range w.scenes {
		speaks := strings.Contains(scene.Scenes[0].Prompt, "\nSays: ") && scene.PersonMediaID == ada
		if speaks != (scene.VoiceMediaID == voice) {
			t.Fatalf("the person's voice goes with the parts they speak in and no other: %+v", scene)
		}
	}
	bad := video(Part{Prompt: "x", Seconds: 5, Says: "Hi.", Spoken: true, PersonMediaID: ada, PersonVoiceMediaID: "not-an-id"})
	if _, _, err := s.Create(context.Background(), bad, "k-bad-voice"); err == nil {
		t.Fatal("a voice that is not a media id was accepted")
	}
}

func TestMorePhotosOfARoomGoWithItsPartAndOnlyWithAPickedPerson(t *testing.T) {
	s, store, w := setup()
	ada, island, sink := "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10", "7a1c3e5f-2b4d-4f6a-8c0e-1d3f5a7b9c21", "9c2e4a6b-3d5f-4a7c-9e1b-2f4a6c8e0d32"
	created, _, err := s.Create(context.Background(), video(
		Part{Prompt: "Ada in the kitchen", Seconds: 8, Says: "This is the kitchen.", Spoken: true, PersonMediaID: ada, PlaceMediaIDs: []string{island, sink}},
		Part{Prompt: "Ada by the island", Seconds: 6, PersonMediaID: ada, PlaceMediaIDs: []string{island}},
		Part{Prompt: "A street", Seconds: 5, PlaceMediaIDs: []string{island}},
	), "k-rooms")
	if err != nil {
		t.Fatal(err)
	}
	run(t, s, store, created.ID, w, finishAll(w))
	if len(w.scenes) != 3 {
		t.Fatalf("%d clips made, want 3", len(w.scenes))
	}
	for _, scene := range w.scenes {
		want := 0
		switch {
		case strings.Contains(scene.Scenes[0].Prompt, "kitchen"):
			want = 2
		case scene.PersonMediaID == ada:
			want = 1
		}
		if len(scene.PlaceMediaIDs) != want {
			t.Fatalf("a part with a picked person is sent its room's photos and no other part is: %+v", scene)
		}
	}
	nine := make([]string, generate.MaxPlacePhotos+1)
	for i := range nine {
		nine[i] = island
	}
	if _, _, err := s.Create(context.Background(), video(Part{Prompt: "x", Seconds: 5, PersonMediaID: ada, PlaceMediaIDs: nine}), "k-nine"); err == nil {
		t.Fatal("more photos of a place than the model takes were accepted")
	}
	if _, _, err := s.Create(context.Background(), video(Part{Prompt: "x", Seconds: 5, PersonMediaID: ada, PlaceMediaIDs: []string{"not-an-id"}}), "k-bad-room"); err == nil {
		t.Fatal("a place photo that is not a media id was accepted")
	}
}

func TestARefusedClipIsNotTriedAgainAndSaysWhatToChange(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(2)...), "k1")
	if err != nil {
		t.Fatal(err)
	}
	refused := w.jobs[created.Parts[0].JobID]
	refused.Status, refused.Error = jobs.StatusFailed, jobs.RefusedVoice
	w.jobs[refused.ID] = refused
	tries := len(w.keysUsed)
	s.Handle(context.Background(), store.videos[created.ID])
	now := store.videos[created.ID]
	if now.Parts[0].State != PartFailed || now.Parts[0].Fault() != jobs.FaultVoice || len(w.keysUsed) != tries {
		t.Fatalf("part %s, fault %q, %d new tries", now.Parts[0].State, now.Parts[0].Fault(), len(w.keysUsed)-tries)
	}
	if got := now.Trouble(); got != "Part 1 failed. The voice recording was not accepted." {
		t.Fatalf("told while the other part is still being made: %q", got)
	}
}

func TestAClipBeingMadeAgainSaysSo(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(1)...), "k1")
	if err != nil {
		t.Fatal(err)
	}
	if created.Trouble() != "" {
		t.Fatalf("trouble before anything failed: %q", created.Trouble())
	}
	w.finish(created.Parts[0].JobID, jobs.StatusFailed)
	s.Handle(context.Background(), store.videos[created.ID])
	if got := store.videos[created.ID].Trouble(); got != "Part 1 failed. Trying again." {
		t.Fatalf("a part being made again: %q", got)
	}
}

func TestAPartFollowsItsPieceOfTheReferenceAndTheNextTryGoesWithoutIt(t *testing.T) {
	ada, lady := "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10", "5b7d9f1a-3c5e-4a7b-9d1f-3a5c7e9b1d43"
	room := "7a1c3e5f-2b4d-4f6a-8c0e-1d3f5a7b9c21"
	for _, reason := range []string{"", jobs.RefusedSettings, jobs.RefusedPhoto} {
		s, store, w := setup()
		created, _, err := s.Create(context.Background(), video(
			Part{Prompt: "Ada walks", Seconds: 8, Says: "Come in.", Spoken: true, PersonMediaID: ada, OnScreen: generate.OnScreenPerson, ReferenceMediaID: lady, ReferenceStart: 4},
			Part{Prompt: "The room", Seconds: 5, PersonMediaID: ada, ImageMediaID: room, OnScreen: generate.OnScreenPlace, ReferenceMediaID: lady, ReferenceStart: 9},
		), "k1")
		if err != nil {
			t.Fatal(err)
		}
		if first := w.scenes[0]; first.ReferenceMediaID != lady || first.ReferenceStart != 4 {
			t.Fatalf("the person's part lost its piece: %+v", first)
		}
		if p := created.Parts[1]; p.ReferenceMediaID != "" || p.ReferenceStart != 0 {
			t.Fatalf("a part with nobody in it kept a piece: %+v", p)
		}
		failed := w.jobs[created.Parts[0].JobID]
		failed.Status, failed.Error = jobs.StatusFailed, reason
		w.jobs[failed.ID] = failed
		for range 3 {
			s.Handle(context.Background(), store.videos[created.ID])
		}
		var again []generate.Request
		for _, scene := range w.scenes[1:] {
			if strings.Contains(scene.Scenes[0].Prompt, "Ada walks") {
				again = append(again, scene)
			}
		}
		if len(again) != 1 || again[0].ReferenceMediaID != "" {
			t.Fatalf("%q: made again as %+v", reason, again)
		}
	}
}

func TestAPartsReferenceMustBeAMediaFile(t *testing.T) {
	s, _, _ := setup()
	bad := Part{Prompt: "x", Seconds: 5, PersonMediaID: "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10", OnScreen: generate.OnScreenPerson, ReferenceMediaID: "https://evil.example/v.mp4"}
	if _, _, err := s.Create(context.Background(), video(bad), "k"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("accepted: %v", err)
	}
}

func TestAClipThatCanNeverBeSavedStopsTheVideoAndNeverSaysItWasFree(t *testing.T) {
	s, store, w := setup()
	created, _, err := s.Create(context.Background(), video(silent(1)...), "k1")
	if err != nil {
		t.Fatal(err)
	}
	w.noSave = true
	finishAll(w)()
	for range MaxCopyTries - 1 {
		s.Handle(context.Background(), store.videos[created.ID])
	}
	if still := store.videos[created.ID]; still.State != StateRunning {
		t.Fatalf("gave up on saving too soon: %s", still.State)
	}
	s.Handle(context.Background(), store.videos[created.ID])
	done := store.videos[created.ID]
	if done.State == StateRunning || done.Parts[0].State != PartFailed || done.Parts[0].Message != msgUnsaved {
		t.Fatalf("a video that cannot save its clip ran on: %s, part %s %q", done.State, done.Parts[0].State, done.Parts[0].Message)
	}
	if strings.Contains(done.Message, "not charged") {
		t.Fatalf("a paid clip was called free: %q", done.Message)
	}
}

func TestAPartFilmedBySomeoneElseIsAskedForThatWayAndOnlyWhereThePersonIsSeen(t *testing.T) {
	ada, room := "8a0c3a49-2f4e-4c1a-9c0e-3b6f5d1e2a10", "7a1c3e5f-2b4d-4f6a-8c0e-1d3f5a7b9c21"
	s, _, w := setup()
	created, _, err := s.Create(context.Background(), video(
		Part{Prompt: "Ada walks", Seconds: 8, Says: "Come in.", Spoken: true, PersonMediaID: ada, OnScreen: generate.OnScreenPerson, FilmedBy: generate.FilmedByOther, Camera: "From above.", Manner: "Calm."},
		Part{Prompt: "The room", Seconds: 5, PersonMediaID: ada, ImageMediaID: room, OnScreen: generate.OnScreenPlace, FilmedBy: generate.FilmedByOther, Camera: "Push in.", Manner: "Calm."},
	), "k1")
	if err != nil {
		t.Fatal(err)
	}
	if first := w.scenes[0]; first.FilmedBy != generate.FilmedByOther {
		t.Fatalf("the person's part is not asked for as filmed by someone else: %+v", first)
	}
	if first := w.scenes[0]; first.Camera != "From above." || first.Manner != "Calm." {
		t.Fatalf("their own words for the camera must reach the clip: %+v", first)
	}
	if p := created.Parts[1]; p.Camera != "Push in." || p.Manner != "" {
		t.Fatalf("a place keeps the camera words only: %+v", p)
	}
	if p := created.Parts[1]; p.FilmedBy != "" {
		t.Fatalf("a part with nobody in it has nobody to film: %+v", p)
	}
	drone := Part{Prompt: "x", Seconds: 5, PersonMediaID: ada, OnScreen: generate.OnScreenPerson, FilmedBy: "drone"}
	if _, _, err := s.Create(context.Background(), video(drone), "k2"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("an unknown way of filming was accepted: %v", err)
	}
}

type shortFunds struct {
	asked funds.Request
	err   error
}

func (f *shortFunds) Check(_ context.Context, r funds.Request) error {
	f.asked = r
	return f.err
}

func TestAVideoThatCannotBeFinishedStartsNoPartAndIsNotKept(t *testing.T) {
	s, store, w := setup()
	account := &shortFunds{err: &funds.ShortError{Left: 510, Needed: 676}}
	s.Funds = account
	v := video(silent(3)...)
	v.Parts[0].MediaID = uuid.NewString()

	if _, _, err := s.Create(context.Background(), v, "k"); !errors.Is(err, funds.ErrShort) {
		t.Fatalf("a video that cannot be finished was begun: %v", err)
	}
	if len(w.jobs) != 0 || len(store.videos) != 0 {
		t.Fatalf("%d jobs and %d videos were left behind", len(w.jobs), len(store.videos))
	}
	if account.asked.Need.ClipSeconds != 10 || len(account.asked.Keys) == 0 || account.asked.VideoID == "" {
		t.Fatalf("only the two missing parts should be asked for: %+v", account.asked)
	}
	account.err = nil
	if _, isNew, err := s.Create(context.Background(), v, "k"); err != nil || !isNew || len(w.jobs) == 0 {
		t.Fatalf("a video that can be finished did not start: %v", err)
	}
}
