package social

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/url"

	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
)

// VideoStats reads a TikTok post's counters. A post is stored by the publish id
// TikTok gave when it was sent, so the public video id is looked up first; a
// post that is private or still processing has none yet and is skipped.
func (p *TikTokProvider) VideoStats(ctx context.Context, access, publishID string) (Stats, error) {
	videoID, err := p.publicVideoID(ctx, access, publishID)
	if err != nil {
		return Stats{}, err
	}
	body, _ := json.Marshal(map[string]any{"filters": map[string]any{"video_ids": []string{videoID}}})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.queryURL, bytes.NewReader(body))
	if err != nil {
		return Stats{}, err
	}
	req.Header.Set("Authorization", "Bearer "+access)
	req.Header.Set("Content-Type", "application/json; charset=UTF-8")
	var out struct {
		Data struct {
			Videos []struct {
				ViewCount    int64 `json:"view_count"`
				LikeCount    int64 `json:"like_count"`
				CommentCount int64 `json:"comment_count"`
				ShareCount   int64 `json:"share_count"`
			} `json:"videos"`
		} `json:"data"`
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := call(p.http, req, "tiktok", &out); err != nil {
		return Stats{}, err
	}
	if out.Error.Code != "" && out.Error.Code != "ok" {
		return Stats{}, tiktokCode(out.Error.Code)
	}
	if len(out.Data.Videos) == 0 {
		return Stats{}, ErrStatsUnsupported
	}
	v := out.Data.Videos[0]
	return Stats{Views: v.ViewCount, Likes: v.LikeCount, Comments: v.CommentCount, Shares: v.ShareCount}, nil
}

func (p *TikTokProvider) publicVideoID(ctx context.Context, access, publishID string) (string, error) {
	body, _ := json.Marshal(map[string]string{"publish_id": publishID})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.statusURL, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+access)
	req.Header.Set("Content-Type", "application/json; charset=UTF-8")
	var out struct {
		Data struct {
			Status string        `json:"status"`
			IDs    []json.Number `json:"publicaly_available_post_id"`
		} `json:"data"`
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := call(p.http, req, "tiktok", &out); err != nil {
		return "", err
	}
	if out.Error.Code != "" && out.Error.Code != "ok" {
		return "", tiktokCode(out.Error.Code)
	}
	if len(out.Data.IDs) == 0 {
		return "", ErrStatsUnsupported
	}
	return out.Data.IDs[0].String(), nil
}

// VideoStats reads an Instagram post's counters: likes and comments from the
// post itself, views and shares from its insights. A post whose views cannot
// be read (an account that did not allow insights) is not counted.
func (p *InstagramProvider) VideoStats(ctx context.Context, access, mediaID string) (Stats, error) {
	var post struct {
		Likes    int64 `json:"like_count"`
		Comments int64 `json:"comments_count"`
	}
	if err := p.get(ctx, "/"+url.PathEscape(mediaID), url.Values{"fields": {"like_count,comments_count"}, "access_token": {access}}, &post); err != nil {
		return Stats{}, err
	}
	stats := Stats{Likes: post.Likes, Comments: post.Comments}
	var insights struct {
		Data []struct {
			Name   string `json:"name"`
			Values []struct {
				Value int64 `json:"value"`
			} `json:"values"`
		} `json:"data"`
	}
	if err := p.get(ctx, "/"+url.PathEscape(mediaID)+"/insights", url.Values{"metric": {"views,shares"}, "access_token": {access}}, &insights); err != nil {
		var pe *provider.Error
		if asProvider(err, &pe) && pe.Transient {
			return Stats{}, err
		}
		// Without views the numbers would read as a post nobody watched, so
		// the post is skipped rather than recorded with zero views.
		return Stats{}, ErrStatsUnsupported
	}
	viewsRead := false
	for _, metric := range insights.Data {
		if len(metric.Values) == 0 {
			continue
		}
		switch metric.Name {
		case "views":
			stats.Views, viewsRead = metric.Values[0].Value, true
		case "shares":
			stats.Shares = metric.Values[0].Value
		}
	}
	if !viewsRead {
		return Stats{}, ErrStatsUnsupported
	}
	return stats, nil
}
