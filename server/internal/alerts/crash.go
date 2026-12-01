package alerts

import (
	"context"
	"log/slog"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// Kinds of crash. They sit beside the provider kinds (quota, auth) in the same
// list, so one admin page and one email show every problem only we can fix.
const (
	KindServerError = "server_error"
	KindPageError   = "page_error"
)

// MaxWhere and MaxMessage bound what one crash report stores, so a long stack
// or a hostile caller cannot fill the table.
const (
	MaxWhere   = 120
	MaxMessage = 500
)

// Crash is a failure in our own code: a request that ended in 500 or a page
// that showed its error screen. Where groups repeats: the same route or page
// counts up one alert instead of opening a new one each time.
type Crash struct {
	Kind    string
	Where   string
	Message string
	UserID  string
}

var (
	idSegment     = regexp.MustCompile(`^(?:[0-9a-fA-F-]{16,}|\d+)$`)
	controlOrWide = regexp.MustCompile(`[\x00-\x1f\x7f]+`)
)

// PlaceOf turns a path into the place it names, so /editor/<id> and
// /editor/<another id> are one place. Query strings are dropped.
func PlaceOf(path string) string {
	if i := strings.IndexAny(path, "?#"); i >= 0 {
		path = path[:i]
	}
	if !strings.HasPrefix(path, "/") {
		path = "/" + path
	}
	parts := strings.Split(path, "/")
	for i, part := range parts {
		if idSegment.MatchString(part) {
			parts[i] = ":id"
		}
	}
	return clip(strings.Join(parts, "/"), MaxWhere)
}

// Crash records a failure in our own code and tells operators, at most once an
// hour per place. Like Report it never fails the caller.
func (s *Service) Crash(ctx context.Context, c Crash) {
	if s == nil || !IsCrash(c.Kind) {
		return
	}
	where := clip(c.Where, MaxWhere)
	if where == "" {
		where = "unknown"
	}
	alert := Alert{
		Kind: c.Kind, Provider: where, UserID: c.UserID,
		Message: clip(c.Message, MaxMessage),
	}
	if alert.Message == "" {
		alert.Message = "no details"
	}
	ok, times := s.crashes.save(c.Kind + " " + where)
	alert.Count = times
	if !ok {
		slog.Error("crash", "kind", c.Kind, "where", where, "saved", false)
		return
	}
	saveCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	saved, notify, err := s.store.Record(saveCtx, alert)
	slog.Error("crash", "kind", c.Kind, "where", where, "count", saved.Count, "store_error", err)
	if err == nil && notify && s.sender != nil && s.crashes.send(c.Kind) {
		if err := s.sender.Send(saveCtx, saved); err != nil {
			slog.Warn("alert delivery failed", "error", err)
		}
	}
}

// clip removes control characters and cuts to at most n bytes without
// splitting a character.
func clip(text string, n int) string {
	text = strings.TrimSpace(controlOrWide.ReplaceAllString(text, " "))
	if len(text) <= n {
		return text
	}
	cut := n
	for cut > 0 && !utf8.RuneStart(text[cut]) {
		cut--
	}
	return text[:cut]
}

// Crash saves and messages are capped in memory. When the database is down
// every request fails, and each would otherwise add a write to a struggling
// pool; and page reports come from browsers, so their messages need a ceiling
// no number of accounts can lift.
const (
	crashSaveEvery     = time.Minute
	crashMessagesAHour = 6
)

type crashGate struct {
	mu    sync.Mutex
	now   func() time.Time
	saved map[string]time.Time
	held  map[string]int
	sent  map[string][]time.Time
}

func newCrashGate(now func() time.Time) *crashGate {
	return &crashGate{now: now, saved: map[string]time.Time{}, held: map[string]int{}, sent: map[string][]time.Time{}}
}

// save allows one save per place a minute. It returns how many crashes the save
// stands for: itself plus the repeats held back since the last save, so the
// stored count stays true.
func (g *crashGate) save(key string) (bool, int) {
	if g == nil {
		return true, 1
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	now := g.now()
	if len(g.saved) > 1000 {
		for k, at := range g.saved {
			if now.Sub(at) >= crashSaveEvery && g.held[k] == 0 {
				delete(g.saved, k)
			}
		}
	}
	if at, ok := g.saved[key]; ok && now.Sub(at) < crashSaveEvery {
		g.held[key]++
		return false, 0
	}
	g.saved[key] = now
	times := 1 + g.held[key]
	delete(g.held, key)
	return true, times
}

// send allows a few crash messages an hour for each kind, so reports from
// browsers cannot use up the messages meant for server errors.
func (g *crashGate) send(kind string) bool {
	if g == nil {
		return true
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	now := g.now()
	kept := []time.Time{}
	for _, at := range g.sent[kind] {
		if now.Sub(at) < time.Hour {
			kept = append(kept, at)
		}
	}
	if len(kept) >= crashMessagesAHour {
		g.sent[kind] = kept
		return false
	}
	g.sent[kind] = append(kept, now)
	return true
}

// IsCrash says whether a kind is one of ours rather than a provider's.
func IsCrash(kind string) bool { return kind == KindServerError || kind == KindPageError }
