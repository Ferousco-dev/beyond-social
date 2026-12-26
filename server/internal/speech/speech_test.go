package speech

import (
	"strings"
	"testing"
)

func TestARoomIsShownAndNobodyIsToldToStepIntoIt(t *testing.T) {
	for _, want := range []string{`"Here is the kitchen"`, `Never write "step into"`, "stay exactly as they wrote them"} {
		if !strings.Contains(Rule, want) {
			t.Errorf("the rule for spoken words lost %q", want)
		}
	}
}
