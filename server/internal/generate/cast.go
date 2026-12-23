package generate

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
)

// SavedSheet is a look's pictures as the cast keeps them: the links KIE reads,
// how long those links last, and the person's own copies of both pictures.
type SavedSheet struct {
	Name            string
	Look            string
	AspectRatio     string
	Sheet           Sheet
	SceneMediaID    string
	PortraitMediaID string
	DrawnAt         time.Time
	LinksUntil      time.Time
}

// SheetStore is the saved cast: the pictures drawn for each person's looks,
// kept where a restart or a second server can find them.
// *database.CastStore satisfies it.
type SheetStore interface {
	Find(ctx context.Context, userID, key string) (SavedSheet, bool, error)
	Save(ctx context.Context, userID, key string, sheet SavedSheet) error
}

// PictureKeeper copies a drawn picture into the person's own files and reads
// it back. *media.Service satisfies it.
type PictureKeeper interface {
	AdoptPicture(ctx context.Context, userID, sourceURL, name string) (media.Descriptor, error)
	Load(ctx context.Context, userID, id string, max int64) ([]byte, string, error)
}

// castKeep is how long a drawn picture's link is trusted. KIE holds generated
// files for 14 days, so the link is given up two days before the file goes.
const castKeep = 12 * 24 * time.Hour

// rehostKeep is how long a link to a picture sent back to KIE is trusted. It
// matches how long the upload cache reuses a hosted file.
const rehostKeep = 20 * time.Hour

const maxCastName = 40

// castKey names one look in one shape. A clip on its own keeps only a scene,
// so it never shares a row with a sheet that also has a close-up.
func castKey(look, aspectRatio string, withPortrait bool) string {
	kind := "sheet"
	if !withPortrait {
		kind = "scene"
	}
	sum := sha256.Sum256([]byte(kind + "\x00" + aspectRatio + "\x00" + look))
	return hex.EncodeToString(sum[:])
}

// CastName is what a new cast member is called until the person renames
// them: the look up to its first comma or full stop.
func CastName(look string) string {
	name := strings.TrimSpace(look)
	if cut := strings.IndexAny(name, ",.;:\n"); cut > 0 {
		name = strings.TrimSpace(name[:cut])
	}
	if utf8.RuneCountInString(name) > maxCastName {
		name = strings.TrimSpace(string([]rune(name)[:maxCastName]))
	}
	return name
}

// hasCopies reports whether the sheet can be served again from the person's
// own files once KIE has dropped its links.
func (s SavedSheet) hasCopies(withPortrait bool) bool {
	return s.SceneMediaID != "" && (!withPortrait || s.PortraitMediaID != "")
}

// copyPicture keeps one drawn picture as the person's own file. A picture that
// cannot be copied leaves the sheet working from KIE's link alone.
func (h *HeroPhotos) copyPicture(ctx context.Context, userID, url, name string) string {
	if h.Copies == nil || url == "" {
		return ""
	}
	kept, err := h.Copies.AdoptPicture(ctx, userID, url, name)
	if err != nil {
		return ""
	}
	return kept.ID
}

// rehost sends the person's own copy of a picture back to KIE and returns the
// new link.
func (h *HeroPhotos) rehost(ctx context.Context, userID, mediaID string) (string, error) {
	data, mime, err := h.Copies.Load(ctx, userID, mediaID, kie.MaxInputBytes)
	if err != nil {
		return "", err
	}
	return h.Uploader.Upload(ctx, mediaID+extension(mime), mime, data)
}
