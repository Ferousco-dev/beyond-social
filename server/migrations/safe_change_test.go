package migrations

import (
	"io/fs"
	"regexp"
	"strings"
	"testing"
)

// checkedAfter is the last file written before this rule. Those are live and
// can never be edited.
const checkedAfter = "076_shared_reference.sql"

// breaking is anything the version still serving people would trip over: during
// a deploy both run at once, and an open tab stays on the old one for hours.
var breaking = regexp.MustCompile(`(?is)\bdrop\s+(table|column|view|function|type)\b|\brename\s+(to|column)\b|\balter\s+column\s+\S+\s+(set\s+not\s+null|(set\s+data\s+)?type)\b|\badd\s+column\s+(if\s+not\s+exists\s+)?\S+\s+[^,;]*\bnot\s+null\b`)

// retired marks a clean-up of something no running version uses any more.
var retired = regexp.MustCompile(`(?m)^-- retired: \S+.* unused since \d{4}-\d{2}-\d{2}`)

func breaks(sql string) bool {
	if retired.MatchString(sql) {
		return false
	}
	for _, statement := range strings.Split(sql, ";") {
		found := breaking.FindString(statement)
		if found == "" {
			continue
		}
		lower := strings.ToLower(found)
		if strings.HasPrefix(lower, "add") && strings.Contains(strings.ToLower(statement), "default") {
			continue
		}
		return true
	}
	return false
}

func TestADatabaseChangeNeverBreaksTheVersionPeopleAreStillUsing(t *testing.T) {
	names, err := fs.Glob(FS, "*.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range names {
		if name <= checkedAfter {
			continue
		}
		sql, err := fs.ReadFile(FS, name)
		if err != nil {
			t.Fatal(err)
		}
		if breaks(string(sql)) {
			t.Errorf("%s removes, renames or tightens something the running version may still use. Add the new thing beside it, and remove the old one in a later release with a line like: -- retired: videos.style, unused since 2026-12-26", name)
		}
	}
}

func TestWhatCountsAsBreaking(t *testing.T) {
	for sql, want := range map[string]bool{
		"alter table public.media drop column name;":                                                  true,
		"drop table if exists public.media;":                                                          true,
		"alter table public.media rename column name to label;":                                       true,
		"alter table public.media alter column name set not null;":                                    true,
		"alter table public.media alter column size type text;":                                       true,
		"alter table public.media add column mood text not null;":                                     true,
		"alter table public.media add column mood text not null default '';":                          false,
		"alter table public.media add column if not exists mood text;":                                false,
		"create table public.moods (id uuid primary key);":                                            false,
		"alter table public.media alter column name set default 'x';":                                 false,
		"-- retired: media.name, unused since 2026-12-26\nalter table public.media drop column name;": false,
	} {
		if got := breaks(sql); got != want {
			t.Errorf("breaking=%v for %q", got, sql)
		}
	}
}
