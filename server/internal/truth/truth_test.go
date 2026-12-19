package truth

import (
	"strings"
	"testing"
)

func TestTheRuleNamesTheInventionThatReachedACustomer(t *testing.T) {
	for _, must := range []string{"reply or delivery times", "within 24 hours", "guarantees", "promises", "prices"} {
		if !strings.Contains(Rule, must) {
			t.Fatalf("the rule no longer forbids %q", must)
		}
	}
}
