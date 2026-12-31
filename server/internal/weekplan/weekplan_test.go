package weekplan

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"google.golang.org/genai"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
)

type memStore struct{ plans map[string]Plan }

func (m *memStore) Get(_ context.Context, userID, week string) (Plan, bool, error) {
	p, ok := m.plans[userID+week]
	return p, ok, nil
}

func (m *memStore) Save(_ context.Context, userID string, p Plan) (Plan, bool, error) {
	if existing, ok := m.plans[userID+p.Week]; ok {
		return existing, false, nil
	}
	m.plans[userID+p.Week] = p
	return p, true, nil
}

type model struct {
	calls  int
	user   string
	answer string
	err    error
}

const fiveIdeas = `{"ideas":[
{"title":"Morning bake","idea":"Show the first loaf coming out of the oven at 6am.","why":"Mornings sell bread.","day":"Monday"},
{"title":"Ask the baker","idea":"Answer why sourdough takes two days.","why":"People ask it.","day":"Tuesday"},
{"title":"","idea":"A customer tastes the new rye.","why":"Social proof.","day":"Thursday"},
{"title":"Bad day","idea":"A loaf for a made-up day.","why":"x","day":"Someday"},
{"title":"Weekend offer","idea":"Remind people of your offer for Saturday.","why":"Weekend crowd.","day":"Friday"}]}`

func (m *model) GenerateJSON(_ context.Context, _, user string, _ *genai.Schema) ([]byte, gemini.Usage, error) {
	m.calls++
	m.user = user
	if m.answer != "" {
		return []byte(m.answer), gemini.Usage{}, m.err
	}
	return []byte(fiveIdeas), gemini.Usage{}, m.err
}

func newService(m *model) *Service {
	s := NewService(m, &memStore{plans: map[string]Plan{}}, func(context.Context, string) string { return "- We bake sourdough in Lagos" })
	s.now = func() time.Time { return time.Date(2026, 12, 2, 9, 0, 0, 0, time.UTC) }
	return s
}

func TestAWeekIsPlannedOnceFromWhatThePersonSaved(t *testing.T) {
	m := &model{}
	s := newService(m)
	plan, made, err := s.Make(context.Background(), "u1", "Bakery", "SG")
	if err != nil || !made || plan.Week != "2026-W49" {
		t.Fatalf("plan %+v made %v err %v", plan, made, err)
	}
	if !strings.Contains(m.user, "Bakery") || !strings.Contains(m.user, "We bake sourdough") || !strings.Contains(m.user, "Monday 30 November 2026") || !strings.Contains(m.user, "Today is Wednesday 2 December 2026") {
		t.Fatalf("the model is told the business, what they saved and the week: %q", m.user)
	}
	again, made, err := s.Make(context.Background(), "u1", "Bakery", "SG")
	if err != nil || made || m.calls != 1 || again.Week != plan.Week {
		t.Fatalf("a second ask in the same week returns the plan without asking again: made %v calls %d", made, m.calls)
	}
	if current, ok, _ := s.Current(context.Background(), "u1"); !ok || len(current.Ideas) != len(plan.Ideas) {
		t.Fatal("the week's plan is there to show")
	}
}

func TestIdeasWithoutWordsOrADayAreDropped(t *testing.T) {
	ideas, err := Decode([]byte(fiveIdeas))
	if err != nil || len(ideas) != 4 {
		t.Fatalf("four usable ideas, got %d %v", len(ideas), err)
	}
	if ideas[2].Title == "" {
		t.Fatal("an idea with no title gets one from its words")
	}
	if _, err := Decode([]byte(`{"ideas":[{"title":"a","idea":"b","why":"c","day":"Monday"}]}`)); err == nil {
		t.Fatal("a plan with fewer than three ideas is not a plan")
	}
}

func TestAPlanThatCannotBeWrittenSavesNothing(t *testing.T) {
	s := newService(&model{err: errors.New("down")})
	if _, made, err := s.Make(context.Background(), "u1", "", "SG"); !errors.Is(err, ErrUnavailable) || !made {
		t.Fatalf("err %v made %v: the call was made and failed, so the charge is refunded", err, made)
	}
	if _, ok, _ := s.Current(context.Background(), "u1"); ok {
		t.Fatal("nothing saved")
	}
}

func TestWeeksRunMondayToSunday(t *testing.T) {
	sunday := time.Date(2026, 12, 6, 23, 0, 0, 0, time.UTC)
	monday := time.Date(2026, 12, 7, 1, 0, 0, 0, time.UTC)
	if WeekOf(sunday) == WeekOf(monday) {
		t.Fatal("Monday starts a new week")
	}
}

type pastWork struct {
	made   []string
	posted []Posted
	err    error
}

func (p pastWork) Recent(context.Context, string) ([]string, []Posted, error) {
	return p.made, p.posted, p.err
}

func TestIdeasBuildOnWhatThePersonMadeAndWhatWasWatched(t *testing.T) {
	m := &model{}
	s := newService(m).WithHistory(pastWork{
		made:   []string{"Sourdough scored by hand", "Rye loaf", "Croissant lamination"},
		posted: []Posted{{Title: "Crumb shot", Platform: "tiktok", Views: 12000, Likes: 800}},
	})
	plan, _, err := s.Make(context.Background(), "u1", "Bakery", "SG")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(m.user, "Sourdough scored by hand") || !strings.Contains(m.user, `"Crumb shot" on tiktok: 12000 views, 800 likes`) {
		t.Fatalf("the model is told what they made and what was watched: %q", m.user)
	}
	if plan.Basis != (Basis{Videos: 3, Posts: 1}) {
		t.Fatalf("the plan says what it learned from: %+v", plan.Basis)
	}
	again, _, _ := s.Make(context.Background(), "u1", "Bakery", "SG")
	current, _, _ := s.Current(context.Background(), "u1")
	if again.Basis != plan.Basis || current.Basis != plan.Basis {
		t.Fatalf("every read of the plan says what it learned from: %+v %+v", again.Basis, current.Basis)
	}
}

func TestANewPersonStillGetsAPlanWhenTheirHistoryCannotBeRead(t *testing.T) {
	m := &model{}
	s := newService(m).WithHistory(pastWork{err: errors.New("db down")})
	plan, made, err := s.Make(context.Background(), "u1", "Bakery", "SG")
	if err != nil || !made || plan.Basis != (Basis{}) {
		t.Fatalf("plan %+v made %v err %v", plan, made, err)
	}
	if strings.Contains(m.user, "Videos they made") || strings.Contains(m.user, "best posts") {
		t.Fatalf("no history, no history section: %q", m.user)
	}
}

type shelf struct {
	saved []string
	err   error
}

func (s shelf) Saved(context.Context, string) ([]string, error) { return s.saved, s.err }

func TestANewPersonIsPlannedFromWhatTheySaved(t *testing.T) {
	m := &model{}
	s := newService(m).WithHistory(pastWork{}).WithAssets(shelf{saved: []string{"Sunny Apartment: Lounge, Kitchen"}})
	if _, made, err := s.Make(context.Background(), "u1", "Property", "SG"); err != nil || !made {
		t.Fatalf("nobody has to make videos first: made %v err %v", made, err)
	}
	if !strings.Contains(m.user, "What they can show:\n- Sunny Apartment: Lounge, Kitchen\n") {
		t.Fatalf("the model is told what they have to show: %q", m.user)
	}
}

func TestIdeasAreOnesWeCanMakeFromPhotos(t *testing.T) {
	for _, must := range []string{"They film nothing", "anything the photos cannot show", `Never "I will"`, "understands at once"} {
		if !strings.Contains(system, must) {
			t.Errorf("the plan must say %q", must)
		}
	}
}

func TestAPlanIsStillWrittenWhenAssetsCannotBeRead(t *testing.T) {
	m := &model{}
	s := newService(m).WithAssets(shelf{err: errors.New("db down")})
	if _, _, err := s.Make(context.Background(), "u1", "Property", "SG"); err != nil || strings.Contains(m.user, "What they can show") {
		t.Fatalf("err %v asked %q", err, m.user)
	}
}

func TestIdeaLabelsAreKeptOnlyWhenAllowed(t *testing.T) {
	ideas, err := Decode([]byte(`{"ideas":[
{"title":"a","idea":"one","why":"w","day":"Monday","format":"Tip","seconds":22,"platform":"tiktok"},
{"title":"b","idea":"two","why":"w","day":"Tuesday","format":"Dance","seconds":300,"platform":"myspace"},
{"title":"c","idea":"three","why":"w","day":"Friday"}]}`))
	if err != nil {
		t.Fatal(err)
	}
	if ideas[0].Format != "Tip" || ideas[0].Seconds != 15 || ideas[0].Platform != "tiktok" {
		t.Fatalf("allowed labels stay, a length snaps to the nearest: %+v", ideas[0])
	}
	if ideas[1].Format != "" || ideas[1].Seconds != 60 || ideas[1].Platform != "" {
		t.Fatalf("unknown labels are dropped, a long length caps: %+v", ideas[1])
	}
	if ideas[2].Format != "" || ideas[2].Seconds != 0 {
		t.Fatalf("an older plan without labels still reads: %+v", ideas[2])
	}
}
