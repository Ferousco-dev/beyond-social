package apify

import (
	"regexp"
	"strings"
)

var splitter = regexp.MustCompile(`[^\p{L}\p{N}]+`)

// filler words say nothing about what a video shows, so they never decide a
// match or a hashtag.
var filler = map[string]bool{
	"a": true, "an": true, "and": true, "the": true, "of": true, "for": true, "to": true, "in": true,
	"on": true, "with": true, "my": true, "your": true, "how": true, "best": true, "tips": true,
	"tip": true, "ideas": true, "idea": true, "video": true, "videos": true, "trend": true,
	"trends": true, "trending": true, "viral": true, "new": true,
}

// Words is a search reduced to the words that say what it is about, lower
// case and in order. A search made only of filler keeps its words.
func Words(query string) []string {
	var all, kept []string
	for _, w := range splitter.Split(strings.ToLower(query), -1) {
		if len(w) < 2 {
			continue
		}
		all = append(all, w)
		if !filler[w] {
			kept = append(kept, w)
		}
	}
	if len(kept) == 0 {
		return all
	}
	return kept
}

// With is a search with the words of a business it does not say yet, so "cup"
// for "corporate gifting" finds gifts and not every cup there is.
func With(query, trade string) string {
	said := map[string]bool{}
	for _, w := range Words(query) {
		said[w] = true
	}
	whole := query
	for _, w := range Words(trade) {
		if !said[w] {
			whole += " " + w
		}
	}
	return strings.TrimSpace(whole)
}

// Hashtag is the Instagram tag most likely to be in use for a search: its
// first two meaningful words joined, since long joined tags are rarely used.
func Hashtag(query string) string {
	words := Words(query)
	if len(words) > 2 {
		words = words[:2]
	}
	return nonTag.ReplaceAllString(strings.Join(words, ""), "")
}
