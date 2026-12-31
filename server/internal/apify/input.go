package apify

import (
	"regexp"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

// Actors are third-party and get replaced, so the IDs are overridable.
const (
	DefaultTikTokActor    = "clockworks/tiktok-scraper"
	DefaultInstagramActor = "apify/instagram-scraper"
	DefaultYouTubeActor   = "streamers/youtube-scraper"
)

type Actors struct {
	TikTok    string
	Instagram string
	YouTube   string
}

func (a Actors) For(p video.Platform) string {
	switch {
	case p == video.YouTube && a.YouTube != "":
		return a.YouTube
	case p == video.YouTube:
		return DefaultYouTubeActor
	case p == video.TikTok && a.TikTok != "":
		return a.TikTok
	case p == video.TikTok:
		return DefaultTikTokActor
	case a.Instagram != "":
		return a.Instagram
	}
	return DefaultInstagramActor
}

// Criteria is what to scrape: a search term (hashtags start with #) or one video URL.
type Criteria struct {
	Platform video.Platform
	Query    string
	URL      string
	Limit    int
	// WithVideo asks the actor to host the video file itself (a paid add-on on
	// TikTok), so a fresh, fetchable copy exists at transform time.
	WithVideo bool
	// Trade is the business a search is for, added to its words. A hashtag is
	// searched as it is.
	Trade string
	// Country is a two-letter code. Only TikTok can search from a country.
	Country string
}

// words is what to search for. A hashtag is one thing already.
func (c Criteria) words() string {
	if strings.HasPrefix(c.Query, "#") {
		return c.Query
	}
	return With(c.Query, c.Trade)
}

var nonTag = regexp.MustCompile(`[^a-z0-9]`)

// BuildInput maps criteria onto each actor's documented input schema.
func BuildInput(c Criteria) map[string]any {
	switch c.Platform {
	case video.TikTok:
		return tiktokInput(c)
	case video.YouTube:
		return youtubeInput(c)
	}
	return instagramInput(c)
}

// youtubeInput asks for Shorts only: no long videos and no live streams.
func youtubeInput(c Criteria) map[string]any {
	if c.URL != "" {
		return map[string]any{"startUrls": []map[string]string{{"url": c.URL}}, "maxResults": 1, "maxResultsShorts": 1, "maxResultStreams": 0}
	}
	return map[string]any{
		"searchQueries":    []string{strings.TrimPrefix(c.words(), "#")},
		"maxResults":       0,
		"maxResultsShorts": c.Limit,
		"maxResultStreams": 0,
	}
}

func tiktokInput(c Criteria) map[string]any {
	in := map[string]any{
		"resultsPerPage":       c.Limit,
		"shouldDownloadVideos": c.WithVideo,
		"shouldDownloadCovers": true,
	}
	switch {
	case c.URL != "":
		in["postURLs"] = []string{c.URL}
		in["resultsPerPage"] = 1
	case strings.HasPrefix(c.Query, "#"):
		in["hashtags"] = []string{strings.TrimPrefix(c.Query, "#")}
		if c.Country != "" {
			in["proxyCountryCode"] = c.Country
		}
	default:
		in["searchQueries"] = []string{c.words()}
		in["searchSection"] = "/video"
		if c.Country != "" {
			in["proxyCountryCode"] = c.Country
		}
	}
	return in
}

// Instagram's own search endpoint is blocked for the actor, so terms are
// turned into the hashtag explore page, which still scrapes. Reels rather than
// posts, because a hashtag's post feed is mostly stills. The business has a tag of
// its own, and the two share the results, so a search costs the same.
func instagramInput(c Criteria) map[string]any {
	if c.URL != "" {
		kind := "posts"
		if strings.Contains(c.URL, "/reel") {
			kind = "reels"
		}
		return map[string]any{"directUrls": []string{c.URL}, "resultsType": kind, "resultsLimit": 1, "addParentData": false}
	}
	tags := []string{Hashtag(c.Query)}
	if trade := Hashtag(c.Trade); trade != "" && trade != tags[0] && !strings.HasPrefix(c.Query, "#") {
		if tags[0] == "" {
			tags = nil
		}
		tags = append(tags, trade)
	}
	pages := make([]string, len(tags))
	for i, tag := range tags {
		pages[i] = "https://www.instagram.com/explore/tags/" + tag + "/"
	}
	return map[string]any{
		"directUrls":    pages,
		"resultsType":   "reels",
		"resultsLimit":  (c.Limit + len(tags) - 1) / len(tags),
		"addParentData": false,
	}
}
