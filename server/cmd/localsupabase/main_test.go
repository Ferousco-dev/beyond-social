package main

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func TestOnlyAThrowawayDatabaseOnThisMachineIsAccepted(t *testing.T) {
	const here = "127.0.0.1:54321"
	for name, c := range map[string]struct {
		addr, dsn string
		want      error
	}{
		"throwaway":         {here, "postgres://postgres@localhost:55432/bs_local_test", nil},
		"live host":         {here, "postgres://u:p@aws-0.pooler.supabase.com:5432/bs_local_test", errBadDatabase},
		"not a test name":   {here, "postgres://postgres@localhost:55432/postgres", errBadDatabase},
		"open to the world": {"0.0.0.0:54321", "postgres://postgres@localhost:55432/bs_local_test", errNotLoopback},
	} {
		if err := checkLocal(c.addr, c.dsn); !errors.Is(err, c.want) {
			t.Errorf("%s: got %v, want %v", name, err, c.want)
		}
	}
}

func TestAnUploadLinkWorksForItsOwnFileOnly(t *testing.T) {
	s := &server{secret: []byte("test"), serviceKey: "key", files: t.TempDir(), now: time.Now}
	token, err := s.objectToken("user-media/a/one.jpg", "upload", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	put := func(object string) int {
		req := httptest.NewRequest(http.MethodPut, "/storage/v1/object/upload/sign/"+object+"?token="+token, strings.NewReader("picture"))
		req.Header.Set("Content-Type", "image/jpeg")
		res := httptest.NewRecorder()
		s.handler().ServeHTTP(res, req)
		return res.Code
	}
	if code := put("user-media/a/two.jpg"); code != http.StatusForbidden {
		t.Fatalf("another file was accepted: %d", code)
	}
	if code := put("user-media/a/one.jpg"); code != http.StatusOK {
		t.Fatalf("own file refused: %d", code)
	}
	if data, err := os.ReadFile(s.files + "/user-media/a/one.jpg"); err != nil || string(data) != "picture" {
		t.Fatalf("file = %q, %v", data, err)
	}
}
