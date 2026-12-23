package media

import (
	"context"
	"fmt"
	"net/http"

	"github.com/google/uuid"
)

// AdoptPicture copies a drawn picture from a provider's link into the user's
// own storage, so it keeps working after the provider drops it.
func (s *Service) AdoptPicture(ctx context.Context, userID, sourceURL, name string) (Descriptor, error) {
	data, err := s.fetcher.Fetch(ctx, sourceURL, maxBytes[KindImage])
	if err != nil {
		return Descriptor{}, fmt.Errorf("%w: %v", ErrNotUploaded, err)
	}
	mime := http.DetectContentType(data)
	if kinds[mime] != KindImage {
		return Descriptor{}, ErrUnsupported
	}
	name = cleanName(name)
	if name == "" {
		name = "Picture"
	}
	id := uuid.NewString()
	p := userID + "/" + id + extensions[mime]
	if err := s.storage.Upload(ctx, Bucket, p, mime, data); err != nil {
		return Descriptor{}, err
	}
	item, err := s.store.Create(ctx, Item{ID: id, UserID: userID, Kind: KindImage, Name: name, MIME: mime, Size: int64(len(data)), Path: p})
	if err != nil {
		return Descriptor{}, err
	}
	if err := s.store.MarkReady(ctx, item.ID, item.Size); err != nil {
		return Descriptor{}, err
	}
	item.Ready = true
	return item.Descriptor(), nil
}
