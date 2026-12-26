// Package moves turns the points of a moving body, read from a reference video
// in the person's browser, into a stick figure on black. The figure is all of
// a reference a video model ever sees: no face, clothes, room or writing can be
// in it, because this package draws every pixel from numbers.
package moves

import (
	"context"
	"errors"
	"fmt"
	"image/color"
	"io"
	"math"
)

// The points of one frame, in order: 15 of the body (nose, ears, shoulders,
// elbows, wrists, hips, knees, ankles, left before right), then 21 of the left
// hand and 21 of the right.
const (
	bodyPoints = 15
	handPoints = 21
	Points     = bodyPoints + 2*handPoints
	// Scale is the largest coordinate: a point is 0 to Scale across and down.
	Scale = 1000
	// FPS is what the figure is drawn at, whatever rate it was read at.
	FPS = 24

	MaxSeconds = 180
	minSeconds = 2
	minFPS     = 4
	maxFPS     = 30
	// missing marks a coordinate nobody could see.
	missing = -1
	// jump is how far a point may travel between two readings and still be the
	// same movement. Past it the picture was cut, so nothing is drawn between.
	jump = 0.18 * Scale
	// area is just over the 409,600 pixels the video model asks for.
	area = 416000
)

// MaxBytes is the largest reading taken: MaxSeconds at 12 readings a second.
const MaxBytes = 3 << 20 / 2

var (
	ErrInvalid = errors.New("moves: that is not a reading of a moving person")
	// ErrNobody is a video with no person to follow for most of it.
	ErrNobody = errors.New("moves: no person is seen moving")
)

// Track is a person's movement: one list of x, y pairs a reading.
type Track struct {
	Width  int     `json:"width"`
	Height int     `json:"height"`
	FPS    float64 `json:"fps"`
	Frames [][]int `json:"frames"`
}

// Seconds is how long the movement lasts.
func (t Track) Seconds() float64 { return float64(len(t.Frames)) / t.FPS }

// Check refuses anything a browser could not have read from a video.
func (t Track) Check() error {
	if t.Width < 1 || t.Height < 1 || t.Width > 8192 || t.Height > 8192 || !(t.FPS >= minFPS && t.FPS <= maxFPS) {
		return ErrInvalid
	}
	if s := t.Seconds(); s < minSeconds || s > MaxSeconds+1 {
		return ErrInvalid
	}
	seen := 0
	for _, frame := range t.Frames {
		if len(frame) == 0 {
			continue
		}
		if len(frame) != 2*Points {
			return ErrInvalid
		}
		for _, v := range frame {
			if v < missing || v > Scale {
				return ErrInvalid
			}
		}
		seen++
	}
	if seen*5 < len(t.Frames) {
		return ErrNobody
	}
	return nil
}

// Size is the figure's frame: the reference's shape, in the sizes the video
// model takes (multiples of 16, and enough pixels).
func (t Track) Size() (width, height int) {
	shape := min(max(float64(t.Width)/float64(t.Height), 0.45), 2.2)
	up := func(v float64) int { return int(math.Ceil(v/16)) * 16 }
	return up(math.Sqrt(area * shape)), up(math.Sqrt(area / shape))
}

type bone struct {
	from, to int
	colour   byte
}

var bones = func() []bone {
	list := []bone{
		{3, 4, 1}, {3, 9, 2}, {4, 10, 3}, {9, 10, 4},
		{3, 5, 5}, {5, 7, 6}, {4, 6, 7}, {6, 8, 8},
		{9, 11, 9}, {11, 13, 10}, {10, 12, 11}, {12, 14, 12},
		{0, 1, 13}, {0, 2, 13},
	}
	for hand := range 2 {
		first := bodyPoints + hand*handPoints
		for finger := range 5 {
			before := first
			for joint := range 4 {
				point := first + 1 + finger*4 + joint
				list = append(list, bone{before, point, byte(14 + finger)})
				before = point
			}
		}
	}
	return list
}()

// neck is the bone from between the shoulders to the nose.
const neckColour = 19

var colours = [20][3]byte{
	{0, 0, 0}, {255, 60, 0}, {255, 110, 0}, {180, 255, 0}, {120, 255, 60},
	{255, 170, 0}, {255, 230, 0}, {90, 255, 0}, {0, 255, 90},
	{0, 255, 190}, {0, 220, 255}, {0, 150, 255}, {0, 80, 255},
	{200, 60, 255}, {255, 90, 140}, {255, 200, 90}, {140, 255, 120}, {90, 230, 255}, {170, 150, 255}, {255, 0, 90},
}

// shades are the colours as a video stores them: brightness, then two of tint.
var shades = func() (out [len(colours)][3]byte) {
	for i, c := range colours {
		out[i][0], out[i][1], out[i][2] = color.RGBToYCbCr(c[0], c[1], c[2])
		out[i][0] = byte(16 + int(out[i][0])*219/255)
	}
	return out
}()

// Draw writes the figure at FPS as raw yuv420p frames, which ffmpeg encodes
// without converting anything. It holds one frame at a time.
func (t Track) Draw(ctx context.Context, w io.Writer) error {
	width, height := t.Size()
	c := newCanvas(width, height)
	total := int(t.Seconds() * FPS)
	for i := range total {
		if err := ctx.Err(); err != nil {
			return err
		}
		c.wipe()
		c.figure(t.at(float64(i) / FPS * t.FPS))
		if _, err := w.Write(c.frame); err != nil {
			return fmt.Errorf("moves: %w", err)
		}
	}
	return nil
}

type point struct{ x, y float64 }

type pose [Points]struct {
	point
	seen bool
}

// at is the body between two readings, so the figure moves smoothly.
func (t Track) at(position float64) pose {
	var out pose
	i := min(int(position), len(t.Frames)-1)
	a := t.Frames[i]
	if len(a) == 0 {
		return out
	}
	b := a
	if i+1 < len(t.Frames) && len(t.Frames[i+1]) != 0 {
		b = t.Frames[i+1]
	}
	part := position - float64(i)
	for p := range Points {
		x, y := a[2*p], a[2*p+1]
		if x == missing || y == missing {
			continue
		}
		nx, ny := b[2*p], b[2*p+1]
		at := point{float64(x), float64(y)}
		if nx != missing && ny != missing && math.Hypot(float64(nx-x), float64(ny-y)) < jump {
			at.x += float64(nx-x) * part
			at.y += float64(ny-y) * part
		}
		out[p].point, out[p].seen = at, true
	}
	return out
}

// canvas is one black frame: brightness for every pixel, then each tint at
// half the size both ways.
type canvas struct {
	width, height int
	frame         []byte
	planes        [3]plane
}

type plane struct {
	width, height int
	pixels        []byte
	black         byte
}

func newCanvas(width, height int) *canvas {
	size := width * height
	c := &canvas{width: width, height: height, frame: make([]byte, size*3/2)}
	c.planes = [3]plane{
		{width, height, c.frame[:size], 16},
		{width / 2, height / 2, c.frame[size : size*5/4], 128},
		{width / 2, height / 2, c.frame[size*5/4:], 128},
	}
	return c
}

func (c *canvas) wipe() {
	for _, p := range c.planes {
		for i := range p.pixels {
			p.pixels[i] = p.black
		}
	}
}

func (c *canvas) figure(p pose) {
	thick := max(3, min(c.width, c.height)/110)
	for i, b := range bones {
		radius := thick
		if i >= 14 {
			radius = max(1, thick/2)
		}
		if p[b.from].seen && p[b.to].seen {
			c.line(p[b.from].point, p[b.to].point, radius, b.colour)
		}
	}
	if p[0].seen && p[3].seen && p[4].seen {
		neck := point{(p[3].x + p[4].x) / 2, (p[3].y + p[4].y) / 2}
		c.line(neck, p[0].point, thick, neckColour)
	}
}

// line draws a rounded stick by stamping a disc along it.
func (c *canvas) line(from, to point, radius int, colour byte) {
	sx, sy := float64(c.width)/Scale, float64(c.height)/Scale
	x, y := from.x*sx, from.y*sy
	dx, dy := to.x*sx-x, to.y*sy-y
	steps := max(1, int(math.Max(math.Abs(dx), math.Abs(dy)))/2)
	for i := range steps + 1 {
		part := float64(i) / float64(steps)
		c.disc(int(x+dx*part), int(y+dy*part), radius, colour)
	}
}

func (c *canvas) disc(x, y, radius int, colour byte) {
	shade := shades[colour]
	c.planes[0].disc(x, y, radius, shade[0])
	c.planes[1].disc(x/2, y/2, (radius+1)/2, shade[1])
	c.planes[2].disc(x/2, y/2, (radius+1)/2, shade[2])
}

func (p plane) disc(x, y, radius int, value byte) {
	for row := max(0, y-radius); row <= min(p.height-1, y+radius); row++ {
		for col := max(0, x-radius); col <= min(p.width-1, x+radius); col++ {
			if (row-y)*(row-y)+(col-x)*(col-x) <= radius*radius {
				p.pixels[row*p.width+col] = value
			}
		}
	}
}
