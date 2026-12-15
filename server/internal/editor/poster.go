package editor

import (
	"bytes"
	"context"
	"fmt"
)

// MaxPosterBytes bounds one project's still; a 320-pixel JPEG is about 15 KB.
const MaxPosterBytes = 64 << 10

// Posters keeps the still shown for a project on the Projects page.
type Posters interface {
	SetPoster(ctx context.Context, userID, id string, jpeg []byte) error
	Poster(ctx context.Context, userID, id string) ([]byte, error)
}

// ValidatePoster accepts only a small JPEG: anything else could be served
// back to the browser as something it is not.
func ValidatePoster(data []byte) error {
	if len(data) == 0 || len(data) > MaxPosterBytes {
		return fmt.Errorf("%w: the picture must be a JPEG of at most %d KB", ErrInvalid, MaxPosterBytes>>10)
	}
	if !bytes.HasPrefix(data, []byte{0xFF, 0xD8, 0xFF}) {
		return fmt.Errorf("%w: the picture must be a JPEG", ErrInvalid)
	}
	return nil
}
