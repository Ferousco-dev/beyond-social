package social

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestTikTokStatsFindThePublicVideoThenReadItsCounters(t *testing.T) {
	var asked []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		asked = append(asked, r.URL.Path)
		if r.Header.Get("Authorization") != "Bearer tok" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/status":
			if body["publish_id"] == "private" {
				_, _ = w.Write([]byte(`{"data":{"status":"PUBLISH_COMPLETE","publicaly_available_post_id":[]},"error":{"code":"ok"}}`))
				return
			}
			_, _ = w.Write([]byte(`{"data":{"status":"PUBLISH_COMPLETE","publicaly_available_post_id":[7311112223334445556]},"error":{"code":"ok"}}`))
		case "/query":
			ids, _ := body["filters"].(map[string]any)["video_ids"].([]any)
			if len(ids) != 1 || ids[0] != "7311112223334445556" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			_, _ = w.Write([]byte(`{"data":{"videos":[{"id":"7311112223334445556","view_count":1200,"like_count":80,"comment_count":9,"share_count":14}]},"error":{"code":"ok"}}`))
		}
	}))
	defer srv.Close()
	p := NewTikTok()
	p.statusURL, p.queryURL = srv.URL+"/status", srv.URL+"/query"

	stats, err := p.VideoStats(context.Background(), "tok", "v_pub_1")
	if err != nil || stats != (Stats{Views: 1200, Likes: 80, Comments: 9, Shares: 14}) {
		t.Fatalf("stats %+v err %v (asked %v)", stats, err, asked)
	}
	if _, err := p.VideoStats(context.Background(), "tok", "private"); !errors.Is(err, ErrStatsUnsupported) {
		t.Fatalf("a private post has no public numbers: %v", err)
	}
}

func TestInstagramStatsReadLikesAndAddViewsWhenAllowed(t *testing.T) {
	insights := http.StatusOK
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.HasSuffix(r.URL.Path, "/insights"):
			if insights != http.StatusOK {
				w.WriteHeader(insights)
				return
			}
			_, _ = w.Write([]byte(`{"data":[{"name":"views","values":[{"value":640}]},{"name":"shares","values":[{"value":7}]}]}`))
		default:
			_, _ = w.Write([]byte(`{"like_count":51,"comments_count":4,"id":"m1"}`))
		}
	}))
	defer srv.Close()
	p := NewInstagram()
	p.graph = srv.URL

	stats, err := p.VideoStats(context.Background(), "tok", "m1")
	if err != nil || stats != (Stats{Views: 640, Likes: 51, Comments: 4, Shares: 7}) {
		t.Fatalf("stats %+v err %v", stats, err)
	}
	insights = http.StatusForbidden
	if _, err = p.VideoStats(context.Background(), "tok", "m1"); !errors.Is(err, ErrStatsUnsupported) {
		t.Fatalf("without views the post is skipped, never recorded as unwatched: %v", err)
	}
}

func TestNewStatsScopesAreAskedForOnlyOnceTheAppIsApproved(t *testing.T) {
	c := Credentials{ID: "app"}
	if u := NewTikTok().AuthorizeURL(c, "https://api/cb", "s", "c"); strings.Contains(u, "video.list") {
		t.Fatalf("TikTok refuses sign-in for an unapproved scope: %s", u)
	}
	if u := NewTikTok().WithStats(true).AuthorizeURL(c, "https://api/cb", "s", "c"); !strings.Contains(u, "video.list") {
		t.Fatalf("once approved, stats are asked for: %s", u)
	}
	if u := NewInstagram().AuthorizeURL(c, "https://api/cb", "s", ""); strings.Contains(u, "instagram_manage_insights") {
		t.Fatalf("not before Meta approves it: %s", u)
	}
	if u := NewInstagram().WithInsights(true).AuthorizeURL(c, "https://api/cb", "s", ""); !strings.Contains(u, "instagram_manage_insights") {
		t.Fatalf("once approved: %s", u)
	}
}
