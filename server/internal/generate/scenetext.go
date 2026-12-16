package generate

import (
	"regexp"
	"strings"
)

var briefLabel = regexp.MustCompile(`(?i)^(objective|purpose|target audience|market|says|tone)\s*:|^format for\b|^part \d+ of \d+\b`)

// SceneText keeps only what a camera could see. The brief's marketing labels
// and a part's place in the video are notes for the planner; drawn into a
// picture they turn into text on screen or a stiff, staged scene.
func SceneText(text string) string {
	var kept []string
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || briefLabel.MatchString(line) {
			continue
		}
		kept = append(kept, line)
	}
	return strings.Join(kept, "\n")
}
