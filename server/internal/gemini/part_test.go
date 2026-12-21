package gemini

import (
	"testing"
	"time"
)

func TestAChosenPartIsSentAsTheVideosStartAndEnd(t *testing.T) {
	part := Media{Data: []byte("v"), MIME: "video/mp4", Start: 5 * time.Second, End: 20 * time.Second}.part()
	if part.VideoMetadata == nil || part.VideoMetadata.StartOffset != 5*time.Second || part.VideoMetadata.EndOffset != 20*time.Second {
		t.Fatalf("video metadata = %+v", part.VideoMetadata)
	}
	if whole := (Media{URI: "https://youtu.be/x"}).part(); whole.VideoMetadata != nil || whole.FileData == nil {
		t.Fatalf("a whole video was limited: %+v", whole)
	}
}
