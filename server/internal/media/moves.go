package media

import (
	"context"
	"strings"

	"github.com/google/uuid"
)

// movesSuffix ends the path of every stick figure. Paths are chosen here and
// never by a browser, so it proves the server drew the file itself.
const movesSuffix = ".moves.mp4"

// movesSpace keeps one figure a reference and person: the same two always give
// the same id.
var movesSpace = uuid.MustParse("6d1f0a52-8f0e-4b43-9a5e-2f4c7b1e9d30")

func movesID(userID, referenceID string) string {
	return uuid.NewSHA1(movesSpace, []byte(userID+"/"+referenceID)).String()
}

// Moves is the stick figure already drawn from a person's own reference, or
// ErrNotFound.
func (s *Service) Moves(ctx context.Context, userID, referenceID string) (Descriptor, error) {
	item, err := s.store.Get(ctx, userID, movesID(userID, referenceID))
	if err != nil {
		return Descriptor{}, err
	}
	if !item.Ready {
		return Descriptor{}, ErrNotFound
	}
	return item.Descriptor(), nil
}

// OwnVideo says whether the person has this video, ready to use.
func (s *Service) OwnVideo(ctx context.Context, userID, id string) error {
	item, err := s.store.Get(ctx, userID, id)
	if err != nil {
		return err
	}
	if item.Kind != KindVideo || !item.Ready {
		return ErrNotFound
	}
	return nil
}

// KeepMoves saves the figure drawn from a person's own reference.
func (s *Service) KeepMoves(ctx context.Context, userID, referenceID string, video []byte) (Descriptor, error) {
	if err := s.OwnVideo(ctx, userID, referenceID); err != nil {
		return Descriptor{}, err
	}
	id, size := movesID(userID, referenceID), int64(len(video))
	path := userID + "/" + id + movesSuffix
	if err := s.storage.Upload(ctx, Bucket, path, "video/mp4", video); err != nil {
		return Descriptor{}, err
	}
	item, err := s.store.Get(ctx, userID, id)
	if err != nil {
		item, err = s.store.Create(ctx, Item{ID: id, UserID: userID, Kind: KindVideo, Name: "Movement", MIME: "video/mp4", Size: size, Path: path})
	}
	if err != nil {
		// Two tabs reading the same reference: the other one saved it first.
		if kept, again := s.Moves(ctx, userID, referenceID); again == nil {
			return kept, nil
		}
		return Descriptor{}, err
	}
	return item.Descriptor(), s.store.MarkReady(ctx, id, size)
}

// LoadMoves reads a figure for the video model. Any other file is refused, so a
// request that names a real video can never send it.
func (s *Service) LoadMoves(ctx context.Context, userID, id string, max int64) ([]byte, string, error) {
	item, err := s.store.Get(ctx, userID, id)
	if err != nil {
		return nil, "", err
	}
	if !strings.HasSuffix(item.Path, movesSuffix) {
		return nil, "", ErrUnsupported
	}
	return s.Load(ctx, userID, id, max)
}
