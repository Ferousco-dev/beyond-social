package editor

import (
	"errors"
	"testing"
)

func TestOnlyASmallJPEGCanBeAProjectPicture(t *testing.T) {
	if err := ValidatePoster([]byte{0xFF, 0xD8, 0xFF, 0xE0}); err != nil {
		t.Fatal(err)
	}
	for name, data := range map[string][]byte{
		"empty": nil,
		"png":   []byte("\x89PNG\r\n"),
		"svg":   []byte("<svg onload=alert(1)>"),
		"huge":  append([]byte{0xFF, 0xD8, 0xFF}, make([]byte, MaxPosterBytes)...),
	} {
		if err := ValidatePoster(data); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s: %v", name, err)
		}
	}
}
