package discovery

import (
	"sort"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/apify"
	"github.com/Ferousco-dev/beyond-social/server/internal/video"
)

// Rank puts the videos that match the search first, then those that also
// mention the person's industry, most watched first, and drops the ones that
// match none of the search words. When nothing matches, every video is kept,
// so a search never comes back empty because of this.
func Rank(query, industry string, videos []video.Video) []video.Video {
	words := apify.Words(strings.TrimPrefix(query, "#"))
	trade := apify.Words(industry)
	matched := make([]int, len(videos))
	fits := make([]int, len(videos))
	any := false
	for i, v := range videos {
		matched[i] = matches(words, v)
		fits[i] = matches(trade, v)
		any = any || matched[i] > 0
	}
	order := make([]int, 0, len(videos))
	for i := range videos {
		if !any || matched[i] > 0 {
			order = append(order, i)
		}
	}
	sort.SliceStable(order, func(a, b int) bool {
		x, y := order[a], order[b]
		if matched[x] != matched[y] {
			return matched[x] > matched[y]
		}
		if fits[x] != fits[y] {
			return fits[x] > fits[y]
		}
		if vx, vy := count(videos[x].ViewCount), count(videos[y].ViewCount); vx != vy {
			return vx > vy
		}
		return count(videos[x].LikeCount) > count(videos[y].LikeCount)
	})
	ranked := make([]video.Video, len(order))
	for i, at := range order {
		ranked[i] = videos[at]
	}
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
