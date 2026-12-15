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
	// Country is a two-letter code. Only TikTok can search from a country.
	Country string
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
		"searchQueries":    []string{strings.TrimPrefix(c.Query, "#")},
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
		in["searchQueries"] = []string{c.Query}
		in["searchSection"] = "/video"
		if c.Country != "" {
			in["proxyCountryCode"] = c.Country
		}
	}
	return in
}

// Instagram's own search endpoint is blocked for the actor, so terms are
// turned into the hashtag explore page, which still scrapes. Reels rather than
// posts, because a hashtag's post feed is mostly stills.
func instagramInput(c Criteria) map[string]any {
	if c.URL != "" {
		kind := "posts"
		if strings.Contains(c.URL, "/reel") {
			kind = "reels"
		}
		return map[string]any{"directUrls": []string{c.URL}, "resultsType": kind, "resultsLimit": 1, "addParentData": false}
	}
	tag := Hashtag(c.Query)
	return map[string]any{
		"directUrls":    []string{"https://www.instagram.com/explore/tags/" + tag + "/"},
		"resultsType":   "reels",
		"resultsLimit":  c.Limit,
		"addParentData": false,
	}
}
