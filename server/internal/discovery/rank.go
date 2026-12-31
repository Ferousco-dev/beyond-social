package discovery

import (
	"sort"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/apify"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

// enough is how many videos about both the search and the business make the
// rest not worth showing.
const enough = 3

// Rank decides by the words in the captions, for when the results could not be
// read. It drops the videos that match none of the search words. Once enough
// also mention a business typed by hand, only those are kept: a huge video that shares one
// word with the search is not about it. When nothing matches, every video is
// kept, since the captions may be in another language.
func Rank(query, industry string, videos []video.Video) []video.Video {
	words, typed := apify.Words(strings.TrimPrefix(query, "#")), apify.Words(trade(industry))
	var found, both []video.Video
	for _, v := range videos {
		if matches(words, v) == 0 {
			continue
		}
		found = append(found, v)
		if matches(typed, v) > 0 {
			both = append(both, v)
		}
	}
	switch {
	case len(both) >= enough:
		videos = both
	case len(found) > 0:
		videos = found
	}
	return sorted(query, industry, videos)
}

// sorted puts the videos that say most of the search first, then those that
// also mention the business, then the most watched.
func sorted(query, industry string, videos []video.Video) []video.Video {
	words, trade := apify.Words(strings.TrimPrefix(query, "#")), apify.Words(industry)
	type scored struct {
		video         video.Video
		matched, fits int
	}
	all := make([]scored, len(videos))
	for i, v := range videos {
		all[i] = scored{video: v, matched: matches(words, v), fits: matches(trade, v)}
	}
	sort.SliceStable(all, func(a, b int) bool {
		x, y := all[a], all[b]
		if x.matched != y.matched {
			return x.matched > y.matched
		}
		if x.fits != y.fits {
			return x.fits > y.fits
		}
		if vx, vy := count(x.video.ViewCount), count(y.video.ViewCount); vx != vy {
			return vx > vy
		}
		return count(x.video.LikeCount) > count(y.video.LikeCount)
	})
	ranked := make([]video.Video, len(all))
	for i, s := range all {
		ranked[i] = s.video
	}
	return ranked
}

// businessFirst orders videos already known to be about the search. The ones
// that say the business a person typed come first, since a gifting video that
// says "mug" is a better answer to "cup" than a joke that says "cup".
func businessFirst(query, industry string, videos []video.Video) []video.Video {
	typed := apify.Words(trade(industry))
	ranked := sorted(query, industry, videos)
	sort.SliceStable(ranked, func(a, b int) bool { return matches(typed, ranked[a]) > matches(typed, ranked[b]) })
	return ranked
}

// matches counts the search words found in a video's caption or hashtags. A
// plural in the search also finds the singular ("cakes" finds "cake").
func matches(words []string, v video.Video) int {
	text := strings.ToLower(v.Caption + " " + strings.Join(v.Hashtags, " "))
	found := 0
	for _, w := range words {
		if strings.Contains(text, w) || (len(w) > 3 && strings.HasSuffix(w, "s") && strings.Contains(text, strings.TrimSuffix(w, "s"))) {
			found++
		}
	}
	return found
}

func count(n *int64) int64 {
	if n == nil {
		return 0
	}
	return *n
}
