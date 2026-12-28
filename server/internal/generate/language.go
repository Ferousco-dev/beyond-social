package generate

import (
	"strings"
	"unicode"
)

// everydayEnglish are short words that English lines are full of and other
// languages in Latin letters are not.
var everydayEnglish = map[string]bool{
	"the": true, "is": true, "and": true, "this": true, "here": true, "you": true, "with": true, "of": true,
	"to": true, "for": true, "it": true, "my": true, "your": true, "are": true, "what": true, "have": true,
	"i": true, "we": true, "on": true, "in": true, "that": true, "me": true, "super": true, "stays": true,
}

// spokenIn names the language the words are said in. Without it the video
// model picks one by itself, and once said English words in Chinese.
func spokenIn(words string) string {
	switch language := languageOf(words); language {
	case "Chinese":
		return "in Mandarin Chinese,"
	case "English":
		return "in English only,"
	}
	return "in the language written,"
}

// languageOf tells Chinese and English apart from everything else, or is empty.
func languageOf(words string) string {
	han, latin := 0, 0
	for _, r := range words {
		switch {
		case unicode.In(r, unicode.Hiragana, unicode.Katakana, unicode.Hangul):
			return ""
		case unicode.Is(unicode.Han, r):
			han++
		case unicode.Is(unicode.Latin, r):
			latin++
		}
	}
	if han > 0 && han*4 >= latin {
		return "Chinese"
	}
	for _, word := range strings.FieldsFunc(strings.ToLower(words), func(r rune) bool { return !unicode.IsLetter(r) && r != '\'' }) {
		if everydayEnglish[word] {
			return "English"
		}
	}
	return ""
}
