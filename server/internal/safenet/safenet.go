// Package safenet fetches untrusted URLs without letting them reach private
// networks. User input and provider output both end up here, so nothing is
// trusted: addresses are checked at connect time (which also defeats DNS
// rebinding), redirects are bounded and re-checked, and bodies are size capped.
package safenet

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"syscall"
	"time"
)

var (
	ErrBlockedURL   = errors.New("url is not allowed")
	ErrTooLarge     = errors.New("response exceeds the size limit")
	ErrBadMediaType = errors.New("unsupported media type")
)

const maxRedirects = 3

// ValidateURL accepts only absolute https URLs with a public-looking host.
// It is a cheap early rejection; the dialer is what actually enforces safety.
func ValidateURL(raw string) (*url.URL, error) {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil {
		return nil, ErrBlockedURL
	}
	if addr, err := netip.ParseAddr(u.Hostname()); err == nil && !publicAddr(addr) {
		return nil, ErrBlockedURL
	}
	return u, nil
}

func publicAddr(a netip.Addr) bool {
	a = a.Unmap()
	return a.IsValid() && !a.IsLoopback() && !a.IsPrivate() && !a.IsLinkLocalUnicast() &&
		!a.IsLinkLocalMulticast() && !a.IsMulticast() && !a.IsUnspecified() && !a.IsInterfaceLocalMulticast() &&
		!cgnat.Contains(a)
}

// 100.64.0.0/10 is shared address space used for carrier NAT and some cloud metadata.
var cgnat = netip.MustParsePrefix("100.64.0.0/10")

// control runs after DNS resolution on the exact address being dialled.
func control(_, address string, _ syscall.RawConn) error {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return ErrBlockedURL
	}
	addr, err := netip.ParseAddr(host)
	if err != nil || (!publicAddr(addr)) {
		return fmt.Errorf("%w: non-public address", ErrBlockedURL)
	}
	return nil
}

// NewClient returns an HTTP client for untrusted hosts. It sends no ambient
// credentials and refuses downgrades to http or redirects into private space.
func NewClient(timeout time.Duration) *http.Client {
	dialer := &net.Dialer{Timeout: 10 * time.Second, Control: control}
	return &http.Client{
		Timeout: timeout,
		Transport: &http.Transport{
			DialContext:           dialer.DialContext,
			Proxy:                 nil,
			TLSHandshakeTimeout:   10 * time.Second,
			ResponseHeaderTimeout: 20 * time.Second,
			MaxIdleConns:          10,
			DisableCompression:    true,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) > maxRedirects {
				return errors.New("too many redirects")
			}
			if _, err := ValidateURL(req.URL.String()); err != nil {
				return err
			}
			return nil
		},
	}
}

// Fetch downloads rawURL, refusing anything over maxBytes.
func Fetch(ctx context.Context, client *http.Client, rawURL string, maxBytes int64) ([]byte, error) {
	u, err := ValidateURL(rawURL)
	if err != nil {
		return nil, err
	}
	return download(ctx, client, u.String(), maxBytes)
}

// maxResumes is how many times a download that ran out of time carries on from
// where it stopped, so a slow connection still brings a paid clip in.
const maxResumes = 4

// download fetches an address that has already been checked, refusing anything
// over maxBytes. A slow or broken download is carried on, never begun again,
// as long as each try brought something and the host can serve the rest.
func download(ctx context.Context, client *http.Client, target string, maxBytes int64) ([]byte, error) {
	var got []byte
	version := ""
	for resumed := 0; ; resumed++ {
		part, seen, err := downloadFrom(ctx, client, target, int64(len(got)), version, maxBytes)
		got = append(got, part...)
		if err == nil {
			return got, nil
		}
		if version == "" {
			version = seen
		}
		if len(part) == 0 || version == "" || resumed == maxResumes || ctx.Err() != nil || errors.Is(err, ErrTooLarge) {
			return nil, err
		}
	}
}

// downloadFrom reads a file from one byte on. On an error it still returns what
// arrived, and the version of the file, so the rest can be asked for.
func downloadFrom(ctx context.Context, client *http.Client, target string, from int64, version string, maxBytes int64) ([]byte, string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; BeyondSocial/1.0)")
	want := http.StatusOK
	if from > 0 {
		req.Header.Set("Range", fmt.Sprintf("bytes=%d-", from))
		req.Header.Set("If-Range", version)
		want = http.StatusPartialContent
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, "", withoutLink(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != want {
		return nil, "", fmt.Errorf("fetch media: status %d", resp.StatusCode)
	}
	if from > 0 && !strings.HasPrefix(resp.Header.Get("Content-Range"), fmt.Sprintf("bytes %d-", from)) {
		return nil, "", errors.New("fetch media: the host sent a different part of the file")
	}
	if resp.ContentLength > maxBytes-from {
		return nil, "", ErrTooLarge
	}
	seen := resp.Header.Get("ETag")
	if strings.HasPrefix(seen, "W/") {
		seen = ""
	}
	if seen == "" {
		seen = resp.Header.Get("Last-Modified")
	}
	part, err := readCapped(resp.Body, maxBytes-from)
	return part, seen, err
}

// TestMediaHost is the made-up address the end-to-end test stack's fake
// providers give for generated files. Only a Fetcher built WithTestMedia can
// reach it; every other Fetcher refuses it like any unknown host.
const TestMediaHost = "media.e2e.test"

// Fetcher is a ready-to-use downloader built on NewClient.
type Fetcher struct {
	client *http.Client
	// testOrigin is where https://media.e2e.test is served in the test stack. Empty everywhere else.
	testOrigin string
	testClient *http.Client
	// testStorage is the test stack's own Supabase, whose files sit on a private
	// address. Empty everywhere else; production refuses to start in that mode.
	testStorage string
}

func NewFetcher(timeout time.Duration) Fetcher { return Fetcher{client: NewClient(timeout)} }

// WithTestMedia sends https://media.e2e.test/... to the fake providers at
// origin (plain http on this machine). Every other address keeps the full
// protection. The caller only uses it when E2E_FAKE_PROVIDERS is set, which
// production refuses.
func (f Fetcher) WithTestMedia(origin string) Fetcher {
	f.testOrigin = strings.TrimRight(origin, "/")
	f.testClient = &http.Client{Timeout: f.client.Timeout, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	return f
}

// WithTestStorage lets the end-to-end stack read files back from its local
// Supabase storage. Only its storage paths are reached; every other private
// address stays blocked.
func (f Fetcher) WithTestStorage(origin string) Fetcher {
	f.testStorage = strings.TrimRight(origin, "/")
	if f.testClient == nil {
		f.testClient = &http.Client{Timeout: f.client.Timeout, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	}
	return f
}

func (f Fetcher) Fetch(ctx context.Context, rawURL string, maxBytes int64) ([]byte, error) {
	if f.testStorage != "" && strings.HasPrefix(rawURL, f.testStorage+"/storage/v1/") {
		return download(ctx, f.testClient, rawURL, maxBytes)
	}
	if f.testOrigin != "" {
		if u, err := url.Parse(rawURL); err == nil && u.Scheme == "https" && u.Host == TestMediaHost {
			return download(ctx, f.testClient, f.testOrigin+u.RequestURI(), maxBytes)
		}
	}
	return Fetch(ctx, f.client, rawURL, maxBytes)
}

// withoutLink drops the address from a failed request's error. Storage links
// are signed, so the address is a key to a private file, and errors end up in
// logs and admin alerts. The kind of failure is kept.
func withoutLink(err error) error {
	var urlErr *url.Error
	if errors.As(err, &urlErr) {
		return fmt.Errorf("fetch media: %s: %w", urlErr.Op, urlErr.Err)
	}
	return fmt.Errorf("fetch media: %w", err)
}
