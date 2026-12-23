package safenet

import (
	"context"
	"net/http"
	"strings"
	"testing"
)

func TestAFailedDownloadNeverCarriesTheSignedLinkIntoLogs(t *testing.T) {
	link := "http://127.0.0.1:1/object/sign/private/clip.mp4?token=secret-signature"
	_, err := download(context.Background(), http.DefaultClient, link, 1<<20)
	if err == nil {
		t.Fatal("expected the download to fail")
	}
	if strings.Contains(err.Error(), "secret-signature") || strings.Contains(err.Error(), "clip.mp4") {
		t.Fatalf("the error carries the private link: %v", err)
	}
}
