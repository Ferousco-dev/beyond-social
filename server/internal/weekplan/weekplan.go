// Package weekplan writes a small business owner five video ideas for the
// week, from what they told us about their business. It is the reason to
// come back each Monday: open New Video, see the week's ideas, make one.
package weekplan

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"google.golang.org/genai"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
)

// Ideas is how many ideas a week has.
const Ideas = 5

// Days ideas are suggested for, Monday to Sunday.
var Days = []string{"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}

var (
	// ErrUnavailable means the model could not write the plan; nothing was saved.
	ErrUnavailable = errors.New("week plan unavailable")
)

// Idea is one video to make this week. Idea is written as the person would
// type it into "Start with my own idea".
type Idea struct {
	Title string `json:"title"`
	Idea  string `json:"idea"`
	Why   string `json:"why"`
	Day   string `json:"day"`
}

// Plan is one person's ideas for one week.
type Plan struct {
	Week      string    `json:"week"`
	Ideas     []Idea    `json:"ideas"`
	CreatedAt time.Time `json:"created_at"`
}

// Store keeps one plan per person per week.
type Store interface {
	Get(ctx context.Context, userID, week string) (Plan, bool, error)
	// Save keeps the plan unless one for that week is already there, and
	// returns the one kept and whether it was this one, so of two requests at
	// once only the one whose plan was kept is charged.
	Save(ctx context.Context, userID string, p Plan) (Plan, bool, error)
}

// Model is the part of the Gemini client the plan uses.
type Model interface {
	GenerateJSON(ctx context.Context, system, user string, schema *genai.Schema) ([]byte, gemini.Usage, error)
}

type Service struct {
	model  Model
	store  Store
	memory func(ctx context.Context, userID string) string
	now    func() time.Time
}

// NewService takes what the person saved about themselves from memory, which
// may be empty.
func NewService(model Model, store Store, memory func(ctx context.Context, userID string) string) *Service {
	return &Service{model: model, store: store, memory: memory, now: time.Now}
}

// WeekOf names the ISO week a time falls in, such as 2026-W49.
func WeekOf(t time.Time) string {
	year, week := t.UTC().ISOWeek()
	return fmt.Sprintf("%d-W%02d", year, week)
}

// Current is this week's plan, if one was made.
func (s *Service) Current(ctx context.Context, userID string) (Plan, bool, error) {
	return s.store.Get(ctx, userID, WeekOf(s.now()))
}

// Make writes this week's plan, or returns it when it is already there. made
// says whether this call's plan is the one kept, so only that one is charged;
// a failed attempt also reports made, so its charge is refunded.
func (s *Service) Make(ctx context.Context, userID, industry string) (plan Plan, made bool, err error) {
	week := WeekOf(s.now())
	if existing, ok, err := s.store.Get(ctx, userID, week); err != nil || ok {
		return existing, false, err
	}
	raw, _, err := s.model.GenerateJSON(gemini.Tag(ctx, "week_plan"), system, s.brief(ctx, userID, industry), schema())
	if err != nil {
		return Plan{}, true, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	ideas, err := Decode(raw)
	if err != nil {
		return Plan{}, true, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	saved, kept, err := s.store.Save(ctx, userID, Plan{Week: week, Ideas: ideas, CreatedAt: s.now().UTC()})
	return saved, kept, err
}

const system = `You plan a week of short social videos for a small business owner.
Write five ideas they could film or have made this week, each different: for example a quick tip, a behind the scenes moment, a customer question answered, a product shown in use, an offer or a timely moment of the week.
- "idea": one or two plain sentences written as the owner would type them, saying what the video shows and what it should make people do. No hashtags, no emojis.
- "title": 2 to 5 words.
- "why": one short sentence on why it suits this week or this business.
- "day": the best day to post it, from today to the end of the week, spread out. Never a day that has passed.
Use what they saved about their business. Never invent prices, discounts, names or facts they did not give; when an idea needs one, say "your offer" or similar.`

func (s *Service) brief(ctx context.Context, userID, industry string) string {
	var b strings.Builder
	today := s.now().UTC()
	fmt.Fprintf(&b, "This week started on %s. Today is %s.\n", s.weekStart().Format("Monday 2 January 2006"), today.Format("Monday 2 January 2006"))
	if industry = strings.TrimSpace(industry); industry != "" {
		fmt.Fprintf(&b, "Their business: %s.\n", industry)
	}
	if s.memory != nil {
		if saved := s.memory(ctx, userID); saved != "" {
			b.WriteString(saved + "\n")
		}
	}
	return b.String()
}

func (s *Service) weekStart() time.Time {
	now := s.now().UTC()
	back := (int(now.Weekday()) + 6) % 7
	return now.AddDate(0, 0, -back)
}

func schema() *genai.Schema {
	n := int64(Ideas)
	str := func(max int64) *genai.Schema { return &genai.Schema{Type: genai.TypeString, MaxLength: &max} }
	return &genai.Schema{
		Type: genai.TypeObject,
		Properties: map[string]*genai.Schema{
			"ideas": {
				Type: genai.TypeArray, MinItems: &n, MaxItems: &n,
				Items: &genai.Schema{
					Type: genai.TypeObject,
					Properties: map[string]*genai.Schema{
						"title": str(60),
						"idea":  str(300),
						"why":   str(160),
						"day":   {Type: genai.TypeString, Enum: Days},
					},
					Required: []string{"title", "idea", "why", "day"},
				},
			},
		},
		Required: []string{"ideas"},
	}
}

// Decode reads the model's ideas, keeping those with words and a known day,
// and needs at least three.
func Decode(raw []byte) ([]Idea, error) {
	var answer struct {
		Ideas []Idea `json:"ideas"`
	}
	if err := json.Unmarshal(raw, &answer); err != nil {
		return nil, err
	}
	ideas := []Idea{}
	for _, idea := range answer.Ideas {
		idea = Idea{Title: clip(idea.Title, 60), Idea: clip(idea.Idea, 300), Why: clip(idea.Why, 160), Day: strings.TrimSpace(idea.Day)}
		if idea.Idea == "" || !known(idea.Day) {
			continue
		}
		if idea.Title == "" {
			idea.Title = clip(idea.Idea, 40)
		}
		ideas = append(ideas, idea)
		if len(ideas) == Ideas {
			break
		}
	}
	if len(ideas) < 3 {
		return nil, fmt.Errorf("only %d usable ideas", len(ideas))
	}
	return ideas, nil
}

func known(day string) bool {
	for _, d := range Days {
		if d == day {
			return true
		}
	}
	return false
}

func clip(s string, max int) string {
	s = strings.Join(strings.Fields(s), " ")
	if len(s) <= max {
		return s
	}
	return strings.ToValidUTF8(s[:max], "")
}
