package weekplan

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/discovery"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

type searches struct {
	asked  []discovery.Discovery
	status discovery.Status
	videos []video.Video
}

func (s *searches) Share(_ context.Context, d discovery.Discovery) (discovery.Discovery, error) {
	s.asked = append(s.asked, d)
	d.Status = s.status
	return d, nil
}

func (s *searches) SharedVideos(context.Context, string) ([]video.Video, error) { return s.videos, nil }

func watched(id string, views int64, seconds float64) video.Video {
	return video.Video{Platform: video.TikTok, SourceID: id, PageURL: "https://www.tiktok.com/@a/video/" + id, ThumbnailURL: "https://x/" + id, Caption: "Property agent home tour " + id, CreatorHandle: "a", ViewCount: &views, DurationSeconds: &seconds}
}

func TestOneIndustryIsSearchedOnceForEveryoneInIt(t *testing.T) {
	s := &searches{status: discovery.StatusRunning}
	e := NewIndustryExamples(s)
	for _, ask := range [][3]string{{"u1", "Real estate", "2026-W49"}, {"u2", "real  estate", "2026-W49"}, {"u1", "Car dealer", "2026-W49"}, {"u1", "Real estate", "2026-W50"}} {
		if _, ready, err := e.Best(context.Background(), ask[0], ask[1], "SG", ask[2]); ready || err != nil {
			t.Fatalf("still looking: %v %v", ready, err)
		}
	}
	if s.asked[0].ID != s.asked[1].ID || s.asked[0].ID == s.asked[2].ID || s.asked[0].ID == s.asked[3].ID {
		t.Fatalf("one search per industry per week: %+v", s.asked)
	}
	if s.asked[0].Query != "property agent home tour" || s.asked[2].Query != "car dealer" {
		t.Fatalf("searched by what people in it post: %q %q", s.asked[0].Query, s.asked[2].Query)
	}
}

func TestTheMostWatchedShortVideosAreTheExamples(t *testing.T) {
	none := watched("4", 0, 20)
	s := &searches{status: discovery.StatusCompleted, videos: []video.Video{watched("1", 100, 20), watched("2", 900, 30), watched("3", 5000, 900), none}}
	best, ready, err := NewIndustryExamples(s).Best(context.Background(), "u1", "Real estate", "SG", "2026-W49")
	if err != nil || !ready || len(best) != 2 || best[0].VideoID != "2" {
		t.Fatalf("most watched first, none too long or unseen: %+v %v %v", best, ready, err)
	}
}

type found struct {
	best    []Example
	looking bool
	err     error
}

func (f found) Best(context.Context, string, string, string, string) ([]Example, bool, error) {
	return f.best, !f.looking, f.err
}

func TestEveryIdeaFollowsADifferentVideoFromTheIndustry(t *testing.T) {
	best := []Example{}
	for i := 1; i <= 6; i++ {
		best = append(best, Example{VideoID: fmt.Sprint(i), Caption: fmt.Sprintf("Caption %d", i), Views: int64(1000 * i)})
	}
	m := &model{}
	s := newService(m).WithExamples(found{best: best})
	plan, _, err := s.Make(context.Background(), "u1", "Real estate", "SG")
	if err != nil || !strings.Contains(m.user, `1. "Caption 1", 1000 views`) || plan.Ideas[0].Industry != "Real estate" {
		t.Fatalf("the plan is written from them: %v %q", err, m.user)
	}
	ideas := follow([]Idea{{Title: "a"}, {Title: "b"}, {Title: "c"}, {Title: "d"}}, []int{0, 1, 99, 1}, best)
	if ideas[1].Example.VideoID != "1" || ideas[0].Example != nil || ideas[2].Example != nil || ideas[3].Example != nil {
		t.Fatalf("only the video it was written from is shown, and once: %+v", ideas)
	}
}

func TestAWeekIsStillPlannedWithoutExamples(t *testing.T) {
	plan, made, err := newService(&model{}).WithExamples(found{err: errors.New("no credit")}).Make(context.Background(), "u1", "Real estate", "SG")
	if err != nil || made || plan.Ideas[0].Example != nil {
		t.Fatalf("a week with no real videos is free: %+v %v %v", plan, made, err)
	}
}

func TestAVideoThatOnlySharesAWordWithTheIndustryIsNeverAnExample(t *testing.T) {
	for industry, captions := range map[string][2]string{
		"Health & fitness": {"Fitness coach shows a 5 minute warm up", "Football coach screams at referee"},
		"Education":        {"What my tuition teachers wish you knew", "Teacher gets pranked"},
		"Car dealer":       {"Car dealer walks round this week's stock", "Skin care routine"},
	} {
		good, junk := watched("good", 4_000, 30), watched("junk", 30_000_000, 20)
		good.Caption, junk.Caption = captions[0], captions[1]
		best := mostWatched(SearchFor(industry), []video.Video{junk, good})
		if len(best) != 1 || best[0].VideoID != "good" {
			t.Fatalf("%s: %+v", industry, best)
		}
		if only := mostWatched(SearchFor(industry), []video.Video{junk}); len(only) != 0 {
			t.Fatalf("%s: junk alone is still junk: %+v", industry, only)
		}
	}
	tagged := watched("tagged", 10, 30)
	tagged.Caption = "Day one #fitnesscoach"
	if len(mostWatched("fitness coach tips", []video.Video{tagged})) != 1 {
		t.Fatal("a joined hashtag says both words")
	}
}

func TestOneCloseVideoDoesNotPushOutTheOtherGoodOnes(t *testing.T) {
	exact := watched("exact", 40_000, 30)
	videos := []video.Video{exact}
	for i, caption := range []string{"Tour this home in Bishan", "Property agent day out", "New home, property tour", "Agent shows a home", "#propertyagent reacts"} {
		v := watched(fmt.Sprint(i), int64(500_000+i), 30)
		v.Caption = caption
		videos = append(videos, v)
	}
	if best := mostWatched("property agent home tour", videos); len(best) != 6 {
		t.Fatalf("%+v", best)
	}
}

func TestAWeekIsNotKeptWhenItsVideosAreStillComingOrTheSearchBroke(t *testing.T) {
	m := &model{}
	s := newService(m).WithExamples(found{looking: true})
	if _, _, err := s.Make(context.Background(), "u1", "Real estate", "SG"); !errors.Is(err, ErrStillLooking) || m.calls != 0 {
		t.Fatalf("nothing is written while they are coming: %v", err)
	}
	s.WithExamples(found{err: errSearchFailed})
	plan, made, err := s.Make(context.Background(), "u1", "Real estate", "SG")
	if err != nil || made || len(plan.Ideas) == 0 || plan.Industry != "Real estate" {
		t.Fatalf("shown and free: %+v %v %v", plan, made, err)
	}
	if _, ok, _ := s.Current(context.Background(), "u1"); ok {
		t.Fatal("not kept, so the week can be planned again with videos")
	}
}

func TestAHugeVideoAboutSomethingElseIsNotAnExample(t *testing.T) {
	home, dog, tour := watched("home", 40_000, 30), watched("dog", 20_000_000, 20), watched("tour", 9_000_000, 20)
	home.Caption, dog.Caption, tour.Caption = "Property agent home tour in Sengkang", "Our dog at home", "World tour night one"
	best := mostWatched("property agent home tour", []video.Video{dog, tour, home})
	if len(best) != 1 || best[0].VideoID != "home" {
		t.Fatalf("%+v", best)
	}
}
