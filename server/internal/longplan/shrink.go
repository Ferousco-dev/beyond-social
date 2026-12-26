package longplan

import (
	"bytes"
	"encoding/binary"
	"image"
	"image/color"
	"image/jpeg"
	_ "image/png" // photos are also uploaded as PNG

	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
)

const (
	// sideToSee is the longest side of a photo the model is shown: enough to
	// tell a sofa from a counter, and quick to send.
	sideToSee = 1024
	// maxPixels refuses to open a picture that would fill the server's memory.
	maxPixels = 50_000_000
)

// shrink makes a photo small enough to send quickly. One it cannot make
// smaller is returned as it came.
func shrink(photo gemini.Media) gemini.Media {
	size, _, err := image.DecodeConfig(bytes.NewReader(photo.Data))
	if err != nil || size.Width <= 0 || size.Height <= 0 || size.Height > maxPixels/size.Width {
		return photo
	}
	step := (max(size.Width, size.Height) + sideToSee - 1) / sideToSee
	if step < 2 {
		return photo
	}
	from, _, err := image.Decode(bytes.NewReader(photo.Data))
	if err != nil {
		return photo
	}
	corner := from.Bounds().Min
	to := image.NewRGBA(image.Rect(0, 0, max(1, size.Width/step), max(1, size.Height/step)))
	for y := range to.Rect.Dy() {
		for x := range to.Rect.Dx() {
			to.SetRGBA(x, y, average(from, corner.X+x*step, corner.Y+y*step, step))
		}
	}
	var out bytes.Buffer
	if jpeg.Encode(&out, to, &jpeg.Options{Quality: 82}) != nil || out.Len() >= len(photo.Data) {
		return photo
	}
	return gemini.Media{Data: withTurn(out.Bytes(), photo.Data), MIME: "image/jpeg"}
}

// average is the colour of one square of a picture.
func average(from image.Image, left, top, step int) color.RGBA {
	area := image.Rect(left, top, left+step, top+step).Intersect(from.Bounds())
	var r, g, b, n uint32
	for y := area.Min.Y; y < area.Max.Y; y++ {
		for x := area.Min.X; x < area.Max.X; x++ {
			pr, pg, pb, _ := from.At(x, y).RGBA()
			r, g, b, n = r+pr>>8, g+pg>>8, b+pb>>8, n+1
		}
	}
	n = max(n, 1)
	return color.RGBA{R: uint8(r / n), G: uint8(g / n), B: uint8(b / n), A: 255}
}

// withTurn keeps the note a phone leaves in a photo saying which way is up.
func withTurn(small, original []byte) []byte {
	for at := 2; at+4 <= len(original) && original[0] == 0xFF && original[1] == 0xD8 && original[at] == 0xFF; {
		end := at + 2 + int(binary.BigEndian.Uint16(original[at+2:]))
		if end > len(original) || original[at+1] == 0xDA {
			break
		}
		if original[at+1] == 0xE1 && bytes.HasPrefix(original[at+4:end], []byte("Exif\x00\x00")) {
			return bytes.Join([][]byte{small[:2], original[at:end], small[2:]}, nil)
		}
		at = end
	}
	return small
}
