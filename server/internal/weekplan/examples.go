package weekplan

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/Ferousco-dev/beyond-social/server/internal/apify"
	"github.com/Ferousco-dev/beyond-social/server/internal/discovery"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

const (
	// examplesFound is how many videos one industry's search asks for. Each is
	// billed by the scraper, so it is kept small.
	examplesFound = 20
	// examplesUsed is how many the plan is written from.
	examplesUsed = 8
	// examplesLongest drops long videos: nobody copies a ten minute one here.
	examplesLongest = 180
)

// Example is a real video from the person's industry that an idea follows.
type Example struct {
	Platform string `json:"platform"`
	VideoID  string `json:"video_id"`
	URL      string `json:"url"`
	Cover    string `json:"cover,omitempty"`
	Handle   string `json:"handle,omitempty"`
	Caption  string `json:"caption,omitempty"`
	Views    int64  `json:"views"`
	Seconds  int    `json:"seconds,omitempty"`
}

// Examples finds the most watched videos of an industry. ready is false while
// they are still being looked for.
type Examples interface {
	Best(ctx context.Context, userID, industry, country, week string) (best []Example, ready bool, err error)
}

// Searches keeps the shared searches the examples come from.
type Searches interface {
	Share(ctx context.Context, d discovery.Discovery) (discovery.Discovery, error)
	SharedVideos(ctx context.Context, id string) ([]video.Video, error)
}

// IndustryExamples searches once a week for each industry and shares what it
// finds with everyone in it, so the cost does not grow with the people.
type IndustryExamples struct{ searches Searches }

func NewIndustryExamples(searches Searches) *IndustryExamples {
	return &IndustryExamples{searches: searches}
}

// searchFor is what each industry's own videos are found by. The names in the
// list are too wide to search with.
var searchFor = map[string]string{
	"real estate":           "property agent home tour",
	"ecommerce & retail":    "small shop owner product video",
	"hospitality & food":    "restaurant owner signature dish",
	"health & fitness":      "fitness coach tips",
	"education":             "tuition teacher tips",
	"finance & insurance":   "financial advisor tips",
	"entertainment & media": "behind the scenes creator",
	"marketing agency":      "marketing agency tips",
	"technology & saas":     "software startup founder",
	"other":                 "small business owner",
}

// SearchFor is the words an industry's best videos are searched by. One typed
// by hand is searched as it is.
func SearchFor(industry string) string {
	name := strings.ToLower(strings.Join(strings.Fields(industry), " "))
	if name == "" {
		return ""
	}
	if words, ok := searchFor[name]; ok {
		return words
	}
	return name
}

// errSearchFailed means the search broke, which is not the same as finding
// nothing: it is tried again later.
var errSearchFailed = errors.New("the search for examples failed")

// Best is the industry's most watched videos of the week. The search has the
// same id for everyone in the same industry and week, so many people asking at
// once still start only one.
func (e *IndustryExamples) Best(ctx context.Context, userID, industry, country, week string) ([]Example, bool, error) {
	query := SearchFor(industry)
	if len([]rune(query)) < 2 {
		return nil, true, nil
	}
	found, err := e.searches.Share(ctx, discovery.Discovery{
		ID:     uuid.NewSHA1(uuid.NameSpaceURL, []byte(fmt.Sprintf("week-examples|%s|%s|%s", week, country, query))).String(),
		UserID: userID, Platform: video.TikTok, Kind: discovery.KindSearch, Query: query, Country: country, RequestedLimit: examplesFound,
	})
	if errors.Is(err, discovery.ErrNotFound) {
		return nil, true, nil
	}
	if err != nil {
		return nil, true, err
	}
	if !found.Status.Terminal() {
		return nil, false, nil
	}
	if found.Status == discovery.StatusFailed {
		return nil, true, errSearchFailed
	}
	videos, err := e.searches.SharedVideos(ctx, found.ID)
	if err != nil {
		return nil, true, err
	}
	return mostWatched(query, videos), true, nil
}

// mostWatched is the videos that are about the search, most watched first. A
// video must say at least two of the search's words when there are two to say,
// so a huge video that only shares a word with the industry is never shown.
func mostWatched(query string, videos []video.Video) []Example {
	words := apify.Words(query)
	best := []Example{}
	for _, v := range videos {
		if saysOf(words, v) < min(2, len(words)) {
			continue
		}
		if v.ViewCount == nil || *v.ViewCount <= 0 || v.ThumbnailURL == "" || v.PageURL == "" {
			continue
		}
		example := Example{
			Platform: string(v.Platform), VideoID: v.SourceID, URL: v.PageURL, Cover: v.ThumbnailURL,
			Handle: v.CreatorHandle, Caption: clip(v.Caption, 200), Views: *v.ViewCount,
		}
		if v.DurationSeconds != nil {
			example.Seconds = int(*v.DurationSeconds + 0.5)
		}
		if example.Seconds > examplesLongest {
			continue
		}
		best = append(best, example)
	}
	sort.SliceStable(best, func(a, b int) bool { return best[a].Views > best[b].Views })
	if len(best) > examplesUsed {
		best = best[:examplesUsed]
	}
	return best
}

// saysOf counts the search words a video says, as whole words ("car" is not in
// "care") or at either end of a joined hashtag ("#fitnesscoach").
func saysOf(words []string, v video.Video) int {
	text := strings.ToLower(v.Caption)
	said := map[string]bool{}
	for _, word := range strings.FieldsFunc(text, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) }) {
		said[singular(word)] = true
	}
	tags := []string{}
	for _, tag := range v.Hashtags {
		tags = append(tags, strings.ToLower(strings.TrimPrefix(tag, "#")))
	}
	for _, field := range strings.Fields(text) {
		if strings.HasPrefix(field, "#") {
			tags = append(tags, strings.Split(strings.Trim(field, "#"), "#")...)
		}
	}
	found := 0
	for _, word := range words {
		if said[singular(word)] || inTag(singular(word), tags) || (word[0] >= utf8.RuneSelf && strings.Contains(text, word)) {
			found++
		}
	}
	return found
}

func inTag(word string, tags []string) bool {
	for _, tag := range tags {
		if singular(tag) == word || (len(word) >= 4 && (strings.HasPrefix(tag, word) || strings.HasSuffix(singular(tag), word))) {
			return true
		}
	}
	return false
}

func singular(word string) string {
	if len(word) > 3 && !strings.HasSuffix(word, "ss") {
		return strings.TrimSuffix(word, "s")
	}
	return word
}

// countryOf is a two-letter country, or "" for anywhere.
func countryOf(code string) string {
	code = strings.ToUpper(strings.TrimSpace(code))
	if len(code) != 2 || code[0] < 'A' || code[0] > 'Z' || code[1] < 'A' || code[1] > 'Z' {
		return ""
	}
	return code
}

// WithExamples lets plans follow what is doing well in the person's industry.
func (s *Service) WithExamples(e Examples) *Service {
	s.examples = e
	return s
}

// Prepare looks up the industry's best videos and says whether a plan can be
// written now. It is free and safe to ask again and again.
func (s *Service) Prepare(ctx context.Context, userID, industry, country string) bool {
	_, ready, _ := s.best(ctx, userID, industry, country)
	return ready
}

// best is the industry's best videos. An error means they could not be looked
// up this time: a plan without them is still a plan, but not one to keep.
func (s *Service) best(ctx context.Context, userID, industry, country string) ([]Example, bool, error) {
	if s.examples == nil || strings.TrimSpace(industry) == "" {
		return nil, true, nil
	}
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	return s.examples.Best(ctx, userID, industry, countryOf(country), WeekOf(s.now()))
}

// follow gives each idea the video it was written from. An idea that names
// none, or one already shown, has none: its reason would not match another.
func follow(ideas []Idea, picks []int, best []Example) []Idea {
	taken := map[int]bool{}
	for i := range ideas {
		at := picks[i] - 1
		if at < 0 || at >= len(best) || taken[at] {
			continue
		}
		taken[at] = true
		example := best[at]
		ideas[i].Example = &example
	}
	return ideas
}
