// Command fakeproviders stands in for kie.ai, Apify and Gemini in the
// end-to-end test stack, so every flow can run in CI without generating,
// scraping or paying for anything. The API is pointed here by
// E2E_FAKE_PROVIDERS, which production refuses to start with.
//
// Generated files are answered as https://media.e2e.test/media/..., an address
// only the test stack's fetcher can reach (see safenet.TestMediaHost).
package main

import (
	"embed"
	"encoding/base64"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/longplan"
)

//go:embed media
var media embed.FS

const mediaBase = "https://media.e2e.test/media/"

func main() {
	addr := flag.String("addr", "127.0.0.1:8090", "address to listen on")
	credits := flag.Float64("kie-credits", 1_000_000, "what is left on the video account, to try a short one")
	flag.Parse()
	slog.Info("fake providers listening", "addr", *addr)
	server := &http.Server{Addr: *addr, Handler: newHandler(*credits), ReadHeaderTimeout: 10 * time.Second}
	if err := server.ListenAndServe(); err != nil {
		slog.Error("fake providers stopped", "error", err)
		os.Exit(1)
	}
}

type fakes struct {
	credits float64
	next    atomic.Int64
	mu      sync.Mutex
	tasks   map[string]string
	calls   map[string]int
}

func newHandler(credits float64) http.Handler {
	f := &fakes{credits: credits, tasks: map[string]string{}, calls: map[string]int{}}
	// Task numbers carry on after a restart: the API refuses one it has seen.
	f.next.Store(time.Now().UnixMilli())
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, map[string]any{"ok": true}) })
	mux.HandleFunc("GET /calls", f.listCalls)
	mux.Handle("GET /media/", http.FileServerFS(media))
	mux.HandleFunc("POST /kie-upload/api/file-stream-upload", f.kieUpload)
	mux.HandleFunc("GET /kie/api/v1/chat/credit", f.kieCredit)
	mux.HandleFunc("POST /kie/api/v1/jobs/createTask", f.kieCreate)
	mux.HandleFunc("GET /kie/api/v1/jobs/recordInfo", f.kieRecord)
	mux.HandleFunc("POST /apify/actors/{actor}/runs", f.apifyRun)
	mux.HandleFunc("GET /apify/actor-runs/{run}", f.apifyRun)
	mux.HandleFunc("GET /apify/datasets/{dataset}/items", f.apifyItems)
	mux.HandleFunc("POST /gemini/", f.gemini)
	return mux
}

func (f *fakes) count(name string) {
	f.mu.Lock()
	f.calls[name]++
	f.mu.Unlock()
}

// listCalls lets a test prove a provider was asked, without any real one being involved.
func (f *fakes) listCalls(w http.ResponseWriter, _ *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	writeJSON(w, f.calls)
}

func (f *fakes) id(prefix string) string { return fmt.Sprintf("%s-%d", prefix, f.next.Add(1)) }

func (f *fakes) kieUpload(w http.ResponseWriter, r *http.Request) {
	f.count("kie.upload")
	_, _ = io.Copy(io.Discard, io.LimitReader(r.Body, 64<<20))
	writeJSON(w, map[string]any{"success": true, "code": 200, "msg": "ok", "data": map[string]any{"downloadUrl": mediaBase + "sample.jpg"}})
}

func (f *fakes) kieCredit(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, map[string]any{"code": 200, "msg": "success", "data": f.credits})
}

func (f *fakes) kieCreate(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Model string `json:"model"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body)
	f.count("kie.task:" + body.Model)
	task := f.id("task")
	f.mu.Lock()
	f.tasks[task] = body.Model
	f.mu.Unlock()
	writeJSON(w, map[string]any{"code": 200, "msg": "success", "data": map[string]any{"taskId": task}})
}

// kieRecord answers every task as finished, with a sound for speech models, a
// photo for picture models and a video for the rest.
func (f *fakes) kieRecord(w http.ResponseWriter, r *http.Request) {
	task := r.URL.Query().Get("taskId")
	f.mu.Lock()
	model, known := f.tasks[task]
	f.mu.Unlock()
	if !known {
		writeJSON(w, map[string]any{"code": 404, "msg": "task not found"})
		return
	}
	file := "sample.mp4"
	switch {
	case strings.Contains(model, "speech"):
		file = "sample.mp3"
	case strings.Contains(model, "banana"):
		file = "sample.jpg"
	}
	result, _ := json.Marshal(map[string]any{"resultUrls": []string{mediaBase + file}})
	writeJSON(w, map[string]any{"code": 200, "msg": "success", "data": map[string]any{
		"taskId": task, "state": "success", "progress": 100, "resultJson": string(result),
	}})
}

// apifyRun names the run after the scraper, so a YouTube search reads YouTube rows.
func (f *fakes) apifyRun(w http.ResponseWriter, r *http.Request) {
	f.count("apify.run")
	run, dataset := "run-1", "dataset-1"
	if strings.Contains(r.PathValue("actor")+r.PathValue("run"), "youtube") {
		run, dataset = "run-youtube", "dataset-youtube"
	} else if strings.Contains(r.PathValue("actor")+r.PathValue("run"), "instagram") {
		run, dataset = "run-instagram", "dataset-instagram"
	} else if searched := searchedFor(r); searched != "" {
		run, dataset = "run-1-"+searched, "dataset-1-"+searched
	}
	writeJSON(w, map[string]any{"data": map[string]any{"id": run, "status": "SUCCEEDED", "defaultDatasetId": dataset}})
}

// searchedFor is the words of a search, safe in an address, so the posts it
// finds can say them the way real ones do.
func searchedFor(r *http.Request) string {
	if after, ok := strings.CutPrefix(r.PathValue("run"), "run-1-"); ok {
		return after
	}
	var input struct {
		Queries []string `json:"searchQueries"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&input)
	return base64.RawURLEncoding.EncodeToString([]byte(strings.Join(input.Queries, " ")))
}

// apifyItems returns posts that read as both a TikTok and an Instagram row, so either search works.
func (f *fakes) apifyItems(w http.ResponseWriter, r *http.Request) {
	rows := make([]map[string]any, 0, 6)
	if r.PathValue("dataset") == "dataset-youtube" {
		for i := 1; i <= 6; i++ {
			rows = append(rows, map[string]any{
				"id": fmt.Sprintf("short%d", i), "type": "shorts", "url": fmt.Sprintf("https://www.youtube.com/shorts/short%d", i),
				"title": fmt.Sprintf("Test short %d about baking", i), "text": "#cake", "channelName": "Test Baker", "channelUsername": "@baker",
				"thumbnailUrl": mediaBase + "sample.jpg", "duration": "00:00:15", "viewCount": int64(10000 * i), "likes": int64(900 * i),
				"commentsCount": int64(40 * i), "date": time.Now().Add(-time.Duration(i) * time.Hour).UTC().Format(time.RFC3339), "hashtags": []string{"#cake"},
			})
		}
		writeJSON(w, rows)
		return
	}
	var tags any = []map[string]any{{"name": "cake"}}
	if r.PathValue("dataset") == "dataset-instagram" {
		tags = []string{"cake"}
	}
	about, _ := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(r.PathValue("dataset"), "dataset-1-"))
	for i := 1; i <= 6; i++ {
		views, likes := int64(10000*i), int64(900*i)
		seconds := 15.0
		rows = append(rows, map[string]any{
			"id": fmt.Sprintf("post-%d", i), "text": strings.TrimSpace(fmt.Sprintf("Test post %d about baking #cake %s", i, about)),
			"webVideoUrl":   fmt.Sprintf("https://www.tiktok.com/@baker/video/10000000000000000%02d", i),
			"createTimeISO": time.Now().Add(-time.Duration(i) * time.Hour).UTC().Format(time.RFC3339),
			"playCount":     views, "diggCount": likes, "commentCount": int64(40 * i), "shareCount": int64(10 * i),
			"authorMeta": map[string]any{"name": "baker", "nickName": "Test Baker"},
			"videoMeta":  map[string]any{"duration": seconds, "coverUrl": mediaBase + "sample.jpg", "downloadAddr": mediaBase + "sample.mp4"},
			"hashtags":   tags,
			"shortCode":  fmt.Sprintf("TEST%d", i), "url": fmt.Sprintf("https://www.instagram.com/reel/TEST%d/", i),
			"caption": fmt.Sprintf("Test reel %d about baking", i), "type": "Video", "ownerUsername": "baker", "ownerFullName": "Test Baker",
			"displayUrl": mediaBase + "sample.jpg", "videoUrl": mediaBase + "sample.mp4", "videoDuration": seconds,
			"videoViewCount": views, "videoPlayCount": views, "likesCount": likes, "commentsCount": int64(40 * i),
			"timestamp": time.Now().Add(-time.Duration(i) * time.Hour).UTC().Format(time.RFC3339),
		})
	}
	writeJSON(w, rows)
}

// gemini answers generateContent with JSON built from the schema the caller asked for,
// so every AI feature gets a well-formed answer without the fake knowing about it.
func (f *fakes) gemini(w http.ResponseWriter, r *http.Request) {
	f.count("gemini")
	var body struct {
		Contents []struct {
			Parts []struct {
				Text string `json:"text"`
			} `json:"parts"`
		} `json:"contents"`
		GenerationConfig struct {
			ResponseSchema     map[string]any `json:"responseSchema"`
			ResponseJSONSchema map[string]any `json:"responseJsonSchema"`
		} `json:"generationConfig"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 32<<20)).Decode(&body)
	schema := body.GenerationConfig.ResponseSchema
	if schema == nil {
		schema = body.GenerationConfig.ResponseJSONSchema
	}
	var answer any = "This is a test answer."
	if schema != nil {
		answer = instance(schema, "answer", 0)
	}
	for _, content := range body.Contents {
		for _, part := range content.Parts {
			if lines := linesAsSent(part.Text); lines != nil {
				answer = map[string]any{"parts": lines}
			}
		}
	}
	text, _ := json.Marshal(answer)
	if s, ok := answer.(string); ok && schema == nil {
		text = []byte(s)
	}
	writeJSON(w, map[string]any{
		"candidates":    []any{map[string]any{"content": map[string]any{"role": "model", "parts": []any{map[string]any{"text": string(text)}}}, "finishReason": "STOP"}},
		"usageMetadata": map[string]any{"promptTokenCount": 10, "candidatesTokenCount": 20, "totalTokenCount": 30},
		"modelVersion":  "fake",
	})
}

// linesAsSent hands a video that was edited by hand back as it is, so trying
// the page locally never replaces what someone typed with sample words.
func linesAsSent(prompt string) []any {
	_, list, found := strings.Cut(prompt, longplan.LinesMark)
	var lines []longplan.Line
	if !found || json.Unmarshal([]byte(list), &lines) != nil {
		return nil
	}
	parts := make([]any, len(lines))
	for i, line := range lines {
		shows := line.Shows
		if shows == "" {
			shows = "A slow camera move."
		}
		parts[i] = map[string]any{"shows": shows, "says": line.Says, "on_camera": line.Says != "", "cuts": []any{}}
	}
	return parts
}

func writeJSON(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(value)
}
