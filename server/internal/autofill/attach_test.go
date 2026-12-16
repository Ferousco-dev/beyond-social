package autofill

import (
	"context"
	"errors"
	"strings"
	"testing"
)

type stubFile struct {
	data []byte
	mime string
}

type stubUploads struct {
	files map[string]stubFile
	asked []int64
}

func (u *stubUploads) Load(_ context.Context, _, id string, max int64) ([]byte, string, error) {
	u.asked = append(u.asked, max)
	f, ok := u.files[id]
	if !ok {
		return nil, "", errors.New("not found")
	}
	return f.data, f.mime, nil
}

const attachedReply = `{"seconds":8,"hook":"h","scenes":"s","dialogue":"d","product":"Glow serum",
"seen":[{"file":1,"about":"A white serum bottle with a gold cap"},{"file":2,"about":"Fast handheld cuts in a bathroom"},{"file":9,"about":"made up"}],"first_frame":%d}`

func uploads() *stubUploads {
	return &stubUploads{files: map[string]stubFile{
		"photo": {data: []byte("jpeg-bytes"), mime: "image/jpeg"},
		"clip":  {data: []byte("mp4-bytes"), mime: "video/mp4"},
		"song":  {data: []byte("mp3"), mime: "audio/mpeg"},
	}}
}

func TestAttachedFilesAreShownToTheModelAndTheBriefSaysWhatEachShows(t *testing.T) {
	m := &stubModel{reply: strings.Replace(attachedReply, "%d", "1", 1)}
	files := uploads()
	b, err := NewService(m, stubLibrary{}).WithUploads(files).Fill(context.Background(), "u1", "A promo for my serum", 0, []string{"photo", "clip"}, "")
	if err != nil {
		t.Fatal(err)
	}
	if len(m.media) != 2 || m.media[0].MIME != "image/jpeg" || m.media[1].MIME != "video/mp4" {
		t.Fatalf("the model was shown %v", m.media)
	}
	if !strings.Contains(m.system, "Look at every picture") || !strings.Contains(m.prompt, "1. a picture\n2. a video") {
		t.Fatal("the model was not told how to use the files")
	}
	if len(b.Seen) != 2 || b.Seen[0].MediaID != "photo" || b.Seen[1].Kind != "video" {
		t.Fatalf("seen = %+v, want the two real files only", b.Seen)
	}
	if b.FirstFrameMediaID != "photo" {
		t.Fatalf("first frame = %q, want the photo", b.FirstFrameMediaID)
	}
	if files.asked[1] != MaxAttachmentBytes-int64(len("jpeg-bytes")) {
		t.Fatalf("the second file could use %d bytes, want what the first left", files.asked[1])
	}
}

func TestAVideoNeverStartsTheClip(t *testing.T) {
	m := &stubModel{reply: strings.Replace(attachedReply, "%d", "2", 1)}
	b, err := NewService(m, stubLibrary{}).WithUploads(uploads()).Fill(context.Background(), "u1", "A promo", 0, []string{"photo", "clip"}, "")
	if err != nil {
		t.Fatal(err)
	}
	if b.FirstFrameMediaID != "" {
		t.Fatalf("first frame = %q, a video cannot be one", b.FirstFrameMediaID)
	}
}

func TestAFileThatIsNotAPictureOrVideoIsRefusedBeforeAskingTheModel(t *testing.T) {
	for name, ids := range map[string][]string{"sound": {"song"}, "missing": {"nope"}} {
		m := &stubModel{reply: "{}"}
		_, err := NewService(m, stubLibrary{}).WithUploads(uploads()).Fill(context.Background(), "u1", "A promo", 0, ids, "")
		if !errors.Is(err, ErrAttachment) {
			t.Fatalf("%s: err = %v, want ErrAttachment", name, err)
		}
		if m.media != nil || m.prompt != "" {
			t.Fatalf("%s: the model was asked anyway", name)
		}
	}
	_, err := NewService(&stubModel{}, stubLibrary{}).WithUploads(uploads()).Fill(context.Background(), "u1", "A promo", 0, []string{"a", "b", "c", "d"}, "")
	if !errors.Is(err, ErrInvalid) {
		t.Fatalf("four files: err = %v, want ErrInvalid", err)
	}
}

func TestAnIdeaWithoutFilesIsWrittenFromWordsAlone(t *testing.T) {
	m := &stubModel{reply: `{"seconds":8,"hook":"h","scenes":"s","dialogue":"d"}`}
	b, err := NewService(m, stubLibrary{}).WithUploads(uploads()).Fill(context.Background(), "u1", "A promo", 0, nil, "")
	if err != nil {
		t.Fatal(err)
	}
	if m.media != nil || strings.Contains(m.prompt, "Attached files") || b.Seen != nil || b.FirstFrameMediaID != "" {
		t.Fatal("a plain idea went down the files path")
	}
}
