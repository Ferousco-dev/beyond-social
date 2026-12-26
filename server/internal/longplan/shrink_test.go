package longplan

import (
	"bytes"
	"image"
	"image/jpeg"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
)

func TestABigPhotoIsSentSmallAndStillTheRightWayUp(t *testing.T) {
	var big bytes.Buffer
	if err := jpeg.Encode(&big, image.NewRGBA(image.Rect(0, 0, 3000, 2000)), nil); err != nil {
		t.Fatal(err)
	}
	turn := append([]byte{0xFF, 0xE1, 0, 12}, []byte("Exif\x00\x00turn")...)
	data := bytes.Join([][]byte{big.Bytes()[:2], turn, big.Bytes()[2:]}, nil)
	got := shrink(gemini.Media{Data: data, MIME: "image/jpeg"})
	size, err := jpeg.DecodeConfig(bytes.NewReader(got.Data))
	if err != nil || size.Width != 1000 || size.Height != 666 {
		t.Fatalf("size %dx%d, err %v", size.Width, size.Height, err)
	}
	if !bytes.Contains(got.Data, turn) {
		t.Fatal("a phone photo would be shown to the model on its side")
	}
}

func TestAPhotoThatCannotBeShrunkIsSentAsItCame(t *testing.T) {
	odd := gemini.Media{Data: []byte("not a picture"), MIME: "image/webp"}
	if got := shrink(odd); string(got.Data) != string(odd.Data) || got.MIME != odd.MIME {
		t.Fatalf("got %+v", got)
	}
}
