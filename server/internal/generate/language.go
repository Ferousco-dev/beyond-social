package generate

import (
	"slices"
	"strings"
	"unicode"
)

// everyday are short words each language is full of. The language with most of
// them in a line is the one it is written in.
var everyday = map[string][]string{
	"English":             {"the", "is", "and", "this", "here", "here's", "you", "with", "of", "to", "for", "it", "it's", "my", "your", "are", "what", "have", "i", "we", "on", "in", "that", "me"},
	"Spanish":             {"el", "los", "las", "esta", "este", "es", "aquí", "una", "un", "con", "para", "y", "del", "que", "tiene", "la"},
	"Indonesian or Malay": {"yang", "dan", "ini", "di", "untuk", "dengan", "ada", "anda", "kita", "saya", "sangat", "dapur", "ruang", "bilik", "kamar", "rumah"},
	"French":              {"le", "les", "la", "une", "un", "est", "cette", "voici", "avec", "pour", "et", "des", "vous", "très"},
}

// spokenIn names the language the words are said in. Without it the video
// model picks one by itself, and once said English words in Chinese. The one
// picked for the video wins over the guess: a short Spanish line with none of
// its everyday words was once asked for in English.
func spokenIn(words, picked string) string {
	language := languageOf(words)
	switch picked {
	case "", "English", "Chinese":
	case "Japanese", "Korean":
		language = picked
	default:
		// Words typed in Chinese, or plainly in English, are still said as typed.
		if language != "Chinese" && (language != "English" || everydayWords(words, "English") < 2) {
			language = picked
		}
	}
	switch language {
	case "":
		return "in the language written,"
	case "Chinese":
		return "in Mandarin Chinese only,"
	default:
		return "in " + language + " only,"
	}
}

// languageOf reads the language of a line from its letters and its everyday
// words. Plain Latin letters with no sign of another language are English,
// because a short line such as "Three big bedrooms." must not be left to the
// video model. Empty is any other script or accent.
func languageOf(words string) string {
	han, latin, accents := 0, 0, 0
	for _, r := range words {
		switch {
		case unicode.In(r, unicode.Hiragana, unicode.Katakana, unicode.Hangul):
			return ""
		case unicode.Is(unicode.Han, r):
			han++
		case unicode.Is(unicode.Latin, r):
			latin++
			if r > unicode.MaxASCII {
				accents++
			}
		case unicode.IsLetter(r):
			return ""
		}
	}
	if han > 0 && han*4 >= latin {
		return "Chinese"
	}
	most, best := 0, ""
	for _, language := range []string{"English", "Spanish", "Indonesian or Malay", "French"} {
		if count := everydayWords(words, language); count > most {
			most, best = count, language
		}
	}
	if best == "" && latin > 0 && accents == 0 {
		return "English"
	}
	return best
}

// everydayWords counts the words in a line that this language is full of.
func everydayWords(words, language string) int {
	count := 0
	for _, word := range strings.FieldsFunc(strings.ToLower(strings.ReplaceAll(words, "’", "'")), func(r rune) bool { return !unicode.IsLetter(r) && r != '\'' }) {
		if slices.Contains(everyday[language], word) {
			count++
		}
	}
	return count
}

// KnownLanguage says whether this can be the name of a language: letters and
// spaces only, so nothing else reaches the video model through it.
func KnownLanguage(name string) bool {
	return len(name) <= 40 && !strings.ContainsFunc(name, func(r rune) bool { return r != ' ' && !unicode.IsLetter(r) })
}
