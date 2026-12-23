package httpserver

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// A Go error's own text names packages, databases and providers. People only
// ever read messages written for them, so no handler sends err.Error().
func TestNoHandlerSendsAnErrorsOwnTextToPeople(t *testing.T) {
	raw := regexp.MustCompile(`writeError\([^\n]*err\.Error\(\)`)
	files, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	for _, file := range files {
		if strings.HasSuffix(file, "_test.go") {
			continue
		}
		source, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		for i, line := range strings.Split(string(source), "\n") {
			if raw.MatchString(line) {
				t.Errorf("%s:%d sends an error's own text: %s", file, i+1, strings.TrimSpace(line))
			}
		}
	}
}
