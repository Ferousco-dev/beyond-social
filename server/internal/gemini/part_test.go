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

func TestAVideoIsWatchedAtTheFrameRateAskedSoCameraMovesAreSeen(t *testing.T) {
	part := Media{Data: []byte("v"), MIME: "video/mp4", FPS: 4}.part()
	if part.VideoMetadata == nil || part.VideoMetadata.FPS == nil || *part.VideoMetadata.FPS != 4 {
		t.Fatalf("frame rate not sent: %+v", part.VideoMetadata)
	}
	if part.VideoMetadata.StartOffset != 0 || part.VideoMetadata.EndOffset != 0 {
		t.Fatalf("a whole video was cut: %+v", part.VideoMetadata)
	}
}
