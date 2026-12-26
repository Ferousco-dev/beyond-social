package safenet

import (
	"bytes"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// slowHost sends a file a slice at a time and then stalls, like a slow line.
func slowHost(t *testing.T, file []byte, slice int, etag func(try int) string) (*httptest.Server, *int) {
	t.Helper()
	tries := 0
	host := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tries++
		w.Header().Set("ETag", etag(tries))
		http.ServeContent(&stalling{ResponseWriter: w, left: slice, done: r.Context().Done()}, r, "", time.Time{}, bytes.NewReader(file))
	}))
	t.Cleanup(host.Close)
	return host, &tries
}

type stalling struct {
	http.ResponseWriter
	left int
	done <-chan struct{}
}

func (s *stalling) Write(p []byte) (int, error) {
	n := min(len(p), s.left)
	if n > 0 {
		_, _ = s.ResponseWriter.Write(p[:n])
		s.left -= n
	}
	if n < len(p) {
		s.ResponseWriter.(http.Flusher).Flush()
		<-s.done
		return n, errors.New("stalled")
	}
	return n, nil
}

func same(int) string { return `"v1"` }

func TestASlowDownloadCarriesOnFromWhereItStopped(t *testing.T) {
	file := bytes.Repeat([]byte("0123456789"), 1000)
	host, tries := slowHost(t, file, 4000, same)
	got, err := download(t.Context(), &http.Client{Timeout: 200 * time.Millisecond}, host.URL, 1<<20)
	if err != nil || !bytes.Equal(got, file) {
		t.Fatalf("the whole file arrives in slices: %d bytes, %v", len(got), err)
	}
	if *tries != 3 {
		t.Fatalf("each try carries on, none starts again: %d tries", *tries)
	}
}

func TestASlowDownloadStillStopsAtItsLimits(t *testing.T) {
	file := bytes.Repeat([]byte("0123456789"), 1000)
	client := &http.Client{Timeout: 100 * time.Millisecond}
	host, _ := slowHost(t, file, 4000, same)
	if _, err := download(t.Context(), client, host.URL, 9999); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("a file over the limit is refused: %v", err)
	}
	host, tries := slowHost(t, file, 100, same)
	if _, err := download(t.Context(), client, host.URL, 1<<20); err == nil || *tries != maxResumes+1 {
		t.Fatalf("a host that drips is given up on: %d tries, %v", *tries, err)
	}
}

func TestAFileThatChangedIsNeverJoinedToItsOldHalf(t *testing.T) {
	host, _ := slowHost(t, bytes.Repeat([]byte("0123456789"), 1000), 4000, func(try int) string {
		if try == 1 {
			return `"v1"`
		}
		return `"v2"`
	})
	if got, err := download(t.Context(), &http.Client{Timeout: 100 * time.Millisecond}, host.URL, 1<<20); err == nil {
		t.Fatalf("two versions were joined into %d bytes", len(got))
	}
}
