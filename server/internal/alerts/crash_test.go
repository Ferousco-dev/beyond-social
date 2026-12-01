package alerts

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestACrashIsRecordedOncePerPlaceAndEmailed(t *testing.T) {
	store := &memStore{notify: true}
	sender := &memSender{}
	s := NewService(store, sender)

	s.Crash(context.Background(), Crash{Kind: KindPageError, Where: "/editor/:id", Message: "TypeError: x is undefined", UserID: "u1"})

	if len(store.records) != 1 || store.records[0].Kind != KindPageError || store.records[0].Provider != "/editor/:id" {
		t.Fatalf("want one page_error alert for /editor/:id, got %+v", store.records)
	}
	if len(sender.sent) != 1 {
		t.Fatalf("want the crash emailed once, got %d", len(sender.sent))
	}
}

func TestOnlyCrashKindsAreAccepted(t *testing.T) {
	store := &memStore{}
	NewService(store, nil).Crash(context.Background(), Crash{Kind: "quota", Where: "/x", Message: "pretend to be a provider"})
	if len(store.records) != 0 {
		t.Fatalf("a crash report must not raise a provider alert, got %+v", store.records)
	}
}

func TestACrashReportIsBounded(t *testing.T) {
	store := &memStore{}
	NewService(store, nil).Crash(context.Background(), Crash{
		Kind: KindPageError, Where: strings.Repeat("/a", 500), Message: strings.Repeat("é", 1000) + "\n\x00",
	})
	got := store.records[0]
	if len(got.Provider) > MaxWhere || len(got.Message) > MaxMessage {
		t.Fatalf("where %d and message %d bytes must fit %d and %d", len(got.Provider), len(got.Message), MaxWhere, MaxMessage)
	}
	if !strings.HasSuffix(got.Message, "é") {
		t.Fatalf("the cut must not split a character: %q", got.Message[len(got.Message)-4:])
	}
}

func TestPagesWithDifferentIdsAreOnePlace(t *testing.T) {
	for in, want := range map[string]string{
		"/editor/3f2a9c1e-8b7d-4e5f-9a0b-1c2d3e4f5a6b?tab=ai": "/editor/:id",
		"/dashboard/videos/123/edit":                          "/dashboard/videos/:id/edit",
		"dashboard":                                           "/dashboard",
		"/blog/how-to-film#top":                               "/blog/how-to-film",
		"/blog/2026-plans":                                    "/blog/2026-plans",
	} {
		if got := PlaceOf(in); got != want {
			t.Errorf("PlaceOf(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestANilServiceIgnoresCrashes(t *testing.T) {
	var s *Service
	s.Crash(context.Background(), Crash{Kind: KindServerError, Where: "/x"})
}

func TestRepeatsAtOnePlaceAreSavedOnceAMinute(t *testing.T) {
	now := time.Unix(0, 0)
	g := newCrashGate(func() time.Time { return now })
	if ok, times := g.save("server_error GET /a"); !ok || times != 1 {
		t.Fatalf("first crash: saved %v standing for %d, want true and 1", ok, times)
	}
	for range 49 {
		if ok, _ := g.save("server_error GET /a"); ok {
			t.Fatal("a repeat at the same place within a minute must not be saved")
		}
	}
	if ok, _ := g.save("server_error GET /b"); !ok {
		t.Fatal("another place is saved")
	}
	now = now.Add(time.Minute)
	if ok, times := g.save("server_error GET /a"); !ok || times != 50 {
		t.Fatalf("after a minute: saved %v standing for %d, want true and 50 (this one plus 49 held back)", ok, times)
	}
}

func TestCrashMessagesAreCappedAcrossAllPlaces(t *testing.T) {
	now := time.Unix(0, 0)
	g := newCrashGate(func() time.Time { return now })
	for i := range crashMessagesAHour {
		if !g.send(KindPageError) {
			t.Fatalf("message %d of %d must be sent", i+1, crashMessagesAHour)
		}
	}
	if g.send(KindPageError) {
		t.Fatal("no more page error messages in the same hour, however many places")
	}
	if !g.send(KindServerError) {
		t.Fatal("page reports must not use up the messages for server errors")
	}
	now = now.Add(time.Hour)
	if !g.send(KindPageError) {
		t.Fatal("a new hour sends again")
	}
}

func TestAChatAlertForACrashCannotMentionOrLink(t *testing.T) {
	sink := make(chan string, 1)
	server := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		var body map[string]string
		_ = json.NewDecoder(r.Body).Decode(&body)
		sink <- body["text"]
	}))
	defer server.Close()
	hook := &Webhook{url: func(context.Context) (string, error) { return server.URL, nil }, client: server.Client()}

	err := hook.Send(context.Background(), Alert{Kind: KindPageError, Provider: "/<!channel>/<https://evil.example|pay>/@here/https://evil.example/pay/[Fix billing](https://evil.example)/`x`", Message: "secret upstream body", Count: 3})
	if err != nil {
		t.Fatal(err)
	}
	got := <-sink
	if strings.ContainsAny(got, "<>") || strings.Contains(got, "@here") || strings.Contains(got, "secret") {
		t.Fatalf("chat text must be inert and leave the cause on the alerts page: %q", got)
	}
	if strings.Count(got, "`") != 2 || strings.Index(got, "`") > strings.Index(got, "https") || strings.LastIndex(got, "`") < strings.LastIndex(got, "evil") {
		t.Fatalf("the place, links and all, must sit inside one code span where chats make no links: %q", got)
	}
	if !strings.Contains(got, "/&lt;!channel&gt;") || !strings.Contains(got, "3 time") {
		t.Fatalf("chat text must say where and how often: %q", got)
	}
}
