package autofill

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
)

// attachedFile is one file the person attached, ready for the model.
type attachedFile struct {
	id    string
	kind  string
	media gemini.Media
}

// attached reads the person's files, all within one shared byte budget.
func (s *Service) attached(ctx context.Context, userID string, ids []string) ([]attachedFile, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	if len(ids) > MaxAttachments {
		return nil, fmt.Errorf("%w: attach up to %d files", ErrInvalid, MaxAttachments)
	}
	if s.uploads == nil {
		return nil, fmt.Errorf("%w: files cannot be read here", ErrAttachment)
	}
	files := make([]attachedFile, 0, len(ids))
	left := int64(MaxAttachmentBytes)
	for _, id := range ids {
		if slices.ContainsFunc(files, func(f attachedFile) bool { return f.id == id }) {
			continue
		}
		data, mime, err := s.uploads.Load(ctx, userID, id, left)
		if err != nil {
			return nil, fmt.Errorf("%w: %v", ErrAttachment, err)
		}
		kind, _, _ := strings.Cut(mime, "/")
		if kind != "image" && kind != "video" {
			return nil, fmt.Errorf("%w: %s is not a picture or a video", ErrAttachment, mime)
		}
		left -= int64(len(data))
		files = append(files, attachedFile{id: id, kind: kind, media: gemini.Media{Data: data, MIME: mime}})
	}
	return files, nil
}

// listFiles numbers the attached files for the model, in the order sent.
func listFiles(files []attachedFile) string {
	var b strings.Builder
	b.WriteString("\nAttached files, in order:\n")
	for i, f := range files {
		name := "a picture"
		if f.kind == "video" {
			name = "a video"
		}
		fmt.Fprintf(&b, "%d. %s\n", i+1, name)
	}
	return b.String()
}

// readSeen keeps only what the model said about files that exist, and a first
// frame only when it names a picture: a video cannot start a clip.
func readSeen(raw []byte, files []attachedFile) ([]Seen, string) {
	if len(files) == 0 {
		return nil, ""
	}
	var reply struct {
		Seen []struct {
			File  int    `json:"file"`
			About string `json:"about"`
		} `json:"seen"`
		FirstFrame int `json:"first_frame"`
	}
	if json.Unmarshal(raw, &reply) != nil {
		return nil, ""
	}
	seen := make([]Seen, 0, len(files))
	for _, entry := range reply.Seen {
		if entry.File < 1 || entry.File > len(files) || slices.ContainsFunc(seen, func(s Seen) bool { return s.MediaID == files[entry.File-1].id }) {
			continue
		}
		f := files[entry.File-1]
		seen = append(seen, Seen{MediaID: f.id, Kind: f.kind, About: clip(entry.About, 240)})
	}
	first := ""
	if reply.FirstFrame >= 1 && reply.FirstFrame <= len(files) && files[reply.FirstFrame-1].kind == "image" {
		first = files[reply.FirstFrame-1].id
	}
	return seen, first
}
