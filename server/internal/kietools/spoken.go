package kietools

import (
	"regexp"
	"strings"
	"unicode"
)

// How a voice is asked to speak. The provider's defaults read every line the
// same steady way, which is what makes a voice sound made. Lower stability
// lets the pitch and pace move as a person's do; a little style adds feeling.
const (
	voiceStability  = 0.4
	voiceSimilarity = 0.75
	voiceStyle      = 0.25
)

var (
	spokenLink   = regexp.MustCompile(`https?://\S+|www\.\S+`)
	spokenTag    = regexp.MustCompile(`\[[^\]\n]{1,40}\]`)
	spokenDash   = regexp.MustCompile(`\s+[-–—]+\s+|[–—]+`)
	spokenMarks  = regexp.MustCompile(`[*_#~` + "`" + `]+`)
	spokenShout  = regexp.MustCompile(`([!?])[!?]+`)
	spokenSpaces = regexp.MustCompile(`\s+`)
	spokenGap    = regexp.MustCompile(`\s+([,.!?])`)
	spokenCommas = regexp.MustCompile(`,(\s*,)+`)
)

// SpokenText turns written words into what a person would say out loud:
// no links, symbols or emoji to stumble over, dashes read as short pauses,
// shouted capitals read as plain words, and every line ended so the voice
// breathes between them. Delivery tags such as [laughs] stay only for the
// voice model that acts them; the other one would read them aloud.
func SpokenText(text string, actsTags bool) string {
	lines := []string{}
	for _, line := range strings.Split(text, "\n") {
		line = spokenLink.ReplaceAllString(line, "")
		if !actsTags {
			line = spokenTag.ReplaceAllString(line, "")
		}
		line = strings.ReplaceAll(line, "&", " and ")
		line = spokenDash.ReplaceAllString(line, ", ")
		line = spokenMarks.ReplaceAllString(line, "")
		line = spokenShout.ReplaceAllString(line, "$1")
		line = strings.Map(func(r rune) rune {
			if unicode.Is(unicode.So, r) || unicode.Is(unicode.Sk, r) || unicode.Is(unicode.Cs, r) || r == '\u200d' || r == '\ufe0f' {
				return -1
			}
			return r
		}, line)
		words := strings.Fields(line)
		for i, word := range words {
			words[i] = calm(word)
		}
		line = spokenGap.ReplaceAllString(strings.Join(words, " "), "$1")
		line = strings.Trim(spokenCommas.ReplaceAllString(line, ","), ", ")
		if line == "" {
			continue
		}
		if last := []rune(line); unicode.IsLetter(last[len(last)-1]) || unicode.IsDigit(last[len(last)-1]) {
			line += "."
		}
		lines = append(lines, line)
	}
	return spokenSpaces.ReplaceAllString(strings.Join(lines, " "), " ")
}

// calm lowers a word written in capitals for emphasis, which a voice shouts or
// spells out. Short ones are left alone: they are usually names like USA.
func calm(word string) string {
	letters := 0
	for _, r := range word {
		if unicode.IsLetter(r) {
			if !unicode.IsUpper(r) {
				return word
			}
			letters++
		}
	}
	if letters < 4 {
		return word
	}
	return strings.ToLower(word)
}
