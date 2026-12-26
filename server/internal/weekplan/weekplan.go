// Package weekplan writes a small business owner five video ideas for the
// week, from what they told us about their business. It is the reason to
// come back each Monday: open New Video, see the week's ideas, make one.
package weekplan

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/Ferousco-dev/beyond-social/server/internal/truth"
	"strings"
	"time"

	"google.golang.org/genai"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
)

// Ideas is how many ideas a week has.
const Ideas = 5

// Days ideas are suggested for, Monday to Sunday.
var Days = []string{"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}

// ErrUnavailable means the model could not write the plan; nothing was saved.
var ErrUnavailable = errors.New("week plan unavailable")

// Idea is one video to make this week. Idea is written as the person would
// type it into "Start with my own idea".
type Idea struct {
	Title    string `json:"title"`
	Idea     string `json:"idea"`
	Why      string `json:"why"`
	Day      string `json:"day"`
	Format   string `json:"format,omitempty"`
	Seconds  int    `json:"seconds,omitempty"`
	Platform string `json:"platform,omitempty"`
}

// Formats are the kinds of video an idea can be, shown as its label.
var Formats = []string{"Tip", "Behind the scenes", "Question answered", "Product in use", "Offer", "Story", "Trend"}

// Platforms an idea can be made for first.
var Platforms = []string{"tiktok", "instagram", "youtube"}

// Lengths an idea can run, in seconds.
var Lengths = []int{15, 30, 45, 60}

// Posted is one of the person's published posts and how it did.
type Posted struct {
	Title    string
	Platform string
	Views    int64
	Likes    int64
}

// History is what the person has made and posted, so ideas follow what
// worked for them. Made is their latest finished video prompts, newest first;
// Posted is their best published posts, most viewed first.
type History interface {
	Recent(ctx context.Context, userID string) (made []string, posted []Posted, err error)
}

// Assets is what the person can show in a video today: each place or product
// they saved, in words. It is what a person with no videos yet is planned from.
type Assets interface {
	Saved(ctx context.Context, userID string) ([]string, error)
}

// Basis says what a plan could learn from.
type Basis struct {
	Videos int `json:"videos"`
	Posts  int `json:"posts"`
}

// Plan is one person's ideas for one week.
type Plan struct {
	Week      string    `json:"week"`
	Ideas     []Idea    `json:"ideas"`
	Basis     Basis     `json:"basis"`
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
	model   Model
	store   Store
	memory  func(ctx context.Context, userID string) string
	history History
	assets  Assets
	now     func() time.Time
}

// WithHistory lets plans learn from what the person made and posted.
func (s *Service) WithHistory(h History) *Service {
	s.history = h
	return s
}

// WithAssets lets plans use what the person has to show.
func (s *Service) WithAssets(a Assets) *Service {
	s.assets = a
	return s
}

// recent is the person's history, or nothing when it cannot be read: a plan
// without it is still a good plan.
func (s *Service) recent(ctx context.Context, userID string) ([]string, []Posted, Basis) {
	if s.history == nil {
		return nil, nil, Basis{}
	}
	made, posted, err := s.history.Recent(ctx, userID)
	if err != nil {
		return nil, nil, Basis{}
	}
	return made, posted, Basis{Videos: len(made), Posts: len(posted)}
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
	week := WeekOf(s.now())
	plan, ok, err := s.store.Get(ctx, userID, week)
	if err != nil {
		return plan, ok, err
	}
	_, _, basis := s.recent(ctx, userID)
	if !ok {
		return Plan{Week: week, Ideas: []Idea{}, Basis: basis}, false, nil
	}
	plan.Basis = basis
	return plan, true, nil
}

// Make writes this week's plan, or returns it when it is already there. made
// says whether this call's plan is the one kept, so only that one is charged;
// a failed attempt also reports made, so its charge is refunded.
func (s *Service) Make(ctx context.Context, userID, industry string) (plan Plan, made bool, err error) {
	week := WeekOf(s.now())
	prompts, posted, basis := s.recent(ctx, userID)
	if existing, ok, err := s.store.Get(ctx, userID, week); err != nil || ok {
		existing.Basis = basis
		return existing, false, err
	}
	raw, _, err := s.model.GenerateJSON(gemini.Tag(ctx, "week_plan"), system, s.brief(ctx, userID, industry, prompts, posted), schema())
	if err != nil {
		return Plan{}, true, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	ideas, err := Decode(raw)
	if err != nil {
		return Plan{}, true, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	saved, kept, err := s.store.Save(ctx, userID, Plan{Week: week, Ideas: ideas, CreatedAt: s.now().UTC()})
	saved.Basis = basis
	return saved, kept, err
}

const system = `You plan a week of short social videos for a small business owner.
We make each video for them from their saved photos: a person talks to the camera and the places or products are shown. They film nothing. Write five ideas, each different: for example a quick tip, a customer question answered, one room or product looked at closely, an offer they told us about or a timely moment of the week. Never an idea that needs new filming, cooking, cleaning, guests or anything the photos cannot show.
- "idea": one plain sentence of at most 22 words that says what people will see and hear, starting with a verb such as "Show", "Answer" or "Explain". Never "I will". No hashtags, no emojis.
- "title": 2 to 5 everyday words that someone who has never made a video understands at once.
- "why": one short sentence on why it suits this week or this business.
- "day": the best day to post it, from today to the end of the week, spread out. Never a day that has passed.
- "format": the kind of video, one of the allowed values. Use at least four different formats.
- "seconds": how long it should run.
- "platform": where it should go out first. Spread them across the platforms.
Use what they saved about their business. When they list what they can show, every idea shows one of those by its name and only rooms or things on the list. When they list videos they made, do not repeat them; build on their subjects. When they list their best posts, make more like the most viewed ones and say so in "why".
` + truth.Rule

func (s *Service) brief(ctx context.Context, userID, industry string, made []string, posted []Posted) string {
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
	if s.assets != nil {
		if saved, err := s.assets.Saved(ctx, userID); err == nil && len(saved) > 0 {
			b.WriteString("What they can show:\n")
			for _, asset := range saved {
				fmt.Fprintf(&b, "- %s\n", clip(asset, 300))
			}
		}
	}
	if len(made) > 0 {
		b.WriteString("Videos they made recently, newest first:\n")
		for _, prompt := range made {
			fmt.Fprintf(&b, "- %s\n", clip(prompt, 160))
		}
	}
	if len(posted) > 0 {
		b.WriteString("Their best posts, most viewed first:\n")
		for _, post := range posted {
			fmt.Fprintf(&b, "- %q on %s: %d views, %d likes\n", clip(post.Title, 100), post.Platform, post.Views, post.Likes)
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
						"title":    str(60),
						"idea":     str(300),
						"why":      str(160),
						"day":      {Type: genai.TypeString, Enum: Days},
						"format":   {Type: genai.TypeString, Enum: Formats},
						"seconds":  {Type: genai.TypeInteger},
						"platform": {Type: genai.TypeString, Enum: Platforms},
					},
					Required: []string{"title", "idea", "why", "day", "format", "seconds", "platform"},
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
		idea = Idea{
			Title: clip(idea.Title, 60), Idea: clip(idea.Idea, 300), Why: clip(idea.Why, 160), Day: strings.TrimSpace(idea.Day),
			Format: oneOf(strings.TrimSpace(idea.Format), Formats), Seconds: nearestLength(idea.Seconds), Platform: oneOf(strings.TrimSpace(idea.Platform), Platforms),
		}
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

// oneOf keeps value when it is allowed, else drops it.
func oneOf(value string, allowed []string) string {
	for _, a := range allowed {
		if a == value {
			return a
		}
	}
	return ""
}

// nearestLength snaps a length to the closest allowed one; zero stays zero.
func nearestLength(seconds int) int {
	if seconds <= 0 {
		return 0
	}
	best := Lengths[0]
	for _, l := range Lengths {
		if abs(l-seconds) < abs(best-seconds) {
			best = l
		}
	}
	return best
}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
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
