package mailer

import (
	"strings"
	"testing"
)

func TestAlertLetterSaysWhatIsWrongAndWhatToDo(t *testing.T) {
	quota := alertLetter("kie", "quota", 1)
	if quota.subject != "KIE is running out of credit" || !strings.Contains(strings.Join(quota.body, " "), "Top up") {
		t.Fatalf("quota letter = %+v", quota)
	}
	auth := alertLetter("apify", "auth", 3)
	body := strings.Join(auth.body, " ")
	if auth.subject != "Apify refused its key" || !strings.Contains(body, "Replace the key") || !strings.Contains(body, "3 times") {
		t.Fatalf("auth letter = %+v", auth)
	}
	html := quota.render("https://app.example.com")
	if !strings.Contains(html, "/brand/logo-b-navy.png") || !strings.Contains(html, "/dashboard/admin/alerts") {
		t.Fatal("the email is missing the logo or the link to alerts")
	}
}

func TestACrashLetterNamesNoPageAndAsksForNoKey(t *testing.T) {
	for _, kind := range []string{"server_error", "page_error"} {
		l := alertLetter("/Your-payout-failed-visit-evil.com", kind, 2)
		text := l.subject + " " + l.heading + " " + strings.Join(l.body, " ")
		if strings.Contains(text, "evil") || strings.Contains(text, "key") {
			t.Fatalf("%s letter must not repeat the reported place or talk about keys: %q", kind, text)
		}
		if !strings.Contains(text, "2 times") || l.path != "/dashboard/admin/alerts" {
			t.Fatalf("%s letter must count repeats and link to alerts: %+v", kind, l)
		}
	}
}
