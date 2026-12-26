package httpserver

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/monitor"
)

type fakeMonitor struct {
	since time.Time
	err   error
}

func (f *fakeMonitor) Failures(_ context.Context, since time.Time, _ int) ([]monitor.Failure, error) {
	f.since = since
	return []monitor.Failure{{ID: "j1", What: "video_generate", State: "failed", Reason: "The clip was refused."}}, f.err
}

func (f *fakeMonitor) InProgress(context.Context, int) ([]monitor.Making, error) {
	return []monitor.Making{{ID: "v1", What: "whole_video", PartsDone: 3, Parts: 6}}, f.err
}

const monitorKey = "0123456789abcdef0123456789abcdef"

func mcpHarness(t *testing.T, key string) (*harness, *fakeMonitor) {
	h, m := newHarness(t, &fakeRepo{}, fakePinger{}), &fakeMonitor{}
	h.deps.Monitor, h.deps.MonitorKey = m, func(context.Context) string { return key }
	h.rebuild()
	return h, m
}

func TestTheAssistantAddressIsClosedWithoutTheRightKey(t *testing.T) {
	off, _ := mcpHarness(t, "")
	if res := off.post("/mcp", "", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`); res.Code != http.StatusNotFound {
		t.Fatalf("with no key set: %d", res.Code)
	}
	h, _ := mcpHarness(t, monitorKey)
	for name, given := range map[string]string{"none": "", "wrong": "wrong", "a member's sign-in": h.token(t, alice), "part of it": monitorKey[:31]} {
		if res := h.post("/mcp", given, `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_failures"}}`); res.Code != http.StatusUnauthorized || strings.Contains(res.Body.String(), "refused") {
			t.Errorf("%s: %d %s", name, res.Code, res.Body)
		}
	}
}

func TestTheAssistantCanAskWhatFailedAndWhatIsBeingMade(t *testing.T) {
	h, m := mcpHarness(t, monitorKey)
	for body, want := range map[string]string{
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}`:                    `"protocolVersion":"2025-06-18"`,
		`{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"protocolVersion":"1999-01-01"}}`:                    `"protocolVersion":"2025-11-25"`,
		`{"jsonrpc":"2.0","id":3,"method":"tools/list"}`:                                                              `"name":"list_failures"`,
		`{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"list_failures","arguments":{"minutes":10}}}`: `"reason":"The clip was refused."`,
		`{"jsonrpc":"2.0","id":"five","method":"tools/call","params":{"name":"list_in_progress"}}`:                    `"parts_done":3`,
		`{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"delete_everything"}}`:                        `"code":-32602`,
		`{"jsonrpc":"2.0","id":7,"method":"resources/list"}`:                                                          `"code":-32601`,
		`not json`: `"code":-32700`,
	} {
		if res := h.post("/mcp", monitorKey, body); res.Code != http.StatusOK || !strings.Contains(res.Body.String(), want) {
			t.Errorf("%s: %d %s", body, res.Code, res.Body)
		}
	}
	if res := h.post("/mcp", monitorKey, `{"jsonrpc":"2.0","method":"notifications/initialized"}`); res.Code != http.StatusAccepted || res.Body.Len() != 0 {
		t.Errorf("a notice was answered: %d %s", res.Code, res.Body)
	}
	if res := h.get("/mcp", monitorKey); res.Code != http.StatusMethodNotAllowed {
		t.Errorf("GET: %d", res.Code)
	}
	h.post("/mcp", monitorKey, `{"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"list_failures","arguments":{"minutes":99999999999}}}`)
	if back := time.Since(m.since); back > monitor.MaxWindow+time.Minute {
		t.Errorf("looked back %s", back)
	}
	m.err = errors.New("password authentication failed for user postgres")
	res := h.post("/mcp", monitorKey, `{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"list_failures"}}`)
	if !strings.Contains(res.Body.String(), `"isError":true`) || strings.Contains(res.Body.String(), "postgres") {
		t.Errorf("a database error was shown: %s", res.Body)
	}
}
