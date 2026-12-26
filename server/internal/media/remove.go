package media

import (
	"context"
	"errors"
	"fmt"
)

// fileDeleter is storage that can erase a file. The real client can.
type fileDeleter interface {
	Delete(ctx context.Context, bucket, path string) error
}

// rowDeleter is a store that can forget a file's record. The real store can.
type rowDeleter interface {
	Delete(ctx context.Context, userID, id string) error
}

// Remove erases one of the user's own files for good: the stored file first,
// then its record. A file that could not be erased keeps its record, so the
// next try finds it again. One that is already gone is not an error.
func (s *Service) Remove(ctx context.Context, userID, id string) error {
	item, err := s.store.Get(ctx, userID, id)
	if errors.Is(err, ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	files, ok := s.storage.(fileDeleter)
	rows, known := s.store.(rowDeleter)
	if !ok || !known {
		return errors.New("media: this storage cannot erase files")
	}
	if err := files.Delete(ctx, Bucket, item.Path); err != nil {
		return fmt.Errorf("media: erase file: %w", err)
	}
	return rows.Delete(ctx, userID, id)
}
