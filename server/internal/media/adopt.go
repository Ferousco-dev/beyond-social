package media

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/safenet"
	"github.com/google/uuid"
)

// AdoptVideo copies a finished video from a provider's link into the user's own
// storage, so it keeps working after the provider's link expires and the editor
// can read it. Copying the same job twice returns the first copy.
func (s *Service) AdoptVideo(ctx context.Context, userID, jobID, sourceURL, name string) (Descriptor, error) {
	v, err, _ := s.adopting.Do(userID+"/"+jobID, func() (any, error) {
		// One caller leaving must not fail the others waiting on the same copy.
		shared, cancel := context.WithTimeout(context.WithoutCancel(ctx), 4*time.Minute)
		defer cancel()
		return s.adopt(shared, userID, jobID, sourceURL, name)
	})
	if err != nil {
		return Descriptor{}, err
	}
	return v.(Descriptor), nil
}

// Mixer lays the sound of source under the picture of video.
type Mixer func(ctx context.Context, video, source []byte) ([]byte, error)

// AdoptWithSound copies a finished video like AdoptVideo, first laying the sound
// of the user's own video originalID under it. Providers that change a video
// return it silent; this gives the person their voice back. When the sound
// cannot be added, the silent video is kept rather than lost, and soundAdded
// is false.
func (s *Service) AdoptWithSound(ctx context.Context, userID, jobID, sourceURL, originalID, name string, mix Mixer) (d Descriptor, soundAdded bool, err error) {
	type out struct {
		d     Descriptor
		sound bool
	}
	v, err, _ := s.adopting.Do(userID+"/"+jobID, func() (any, error) {
		shared, cancel := context.WithTimeout(context.WithoutCancel(ctx), 4*time.Minute)
		defer cancel()
		if existing, found, err := s.store.FindByJob(shared, userID, jobID); err != nil {
			return nil, err
		} else if found {
			return out{d: existing.Descriptor()}, nil
		}
		data, err := s.fetcher.Fetch(shared, sourceURL, maxBytes[KindVideo])
		if err != nil {
			return nil, fmt.Errorf("%w: %v", ErrNotUploaded, err)
		}
		sound := false
		if original, _, err := s.Load(shared, userID, originalID, maxBytes[KindVideo]); err != nil {
			slog.Warn("original video unavailable, keeping the edit silent", "job_id", jobID, "error", err)
		} else if mixed, err := mix(shared, data, original); err != nil {
			slog.Warn("could not add the original sound, keeping the edit silent", "job_id", jobID, "error", err)
		} else {
			data, sound = mixed, true
		}
		d, err := s.StoreVideo(shared, userID, jobID, name, data)
		return out{d: d, sound: sound}, err
	})
	if err != nil {
		return Descriptor{}, false, err
	}
	o := v.(out)
	return o.d, o.sound, nil
}

func (s *Service) adopt(ctx context.Context, userID, jobID, sourceURL, name string) (Descriptor, error) {
	if existing, found, err := s.store.FindByJob(ctx, userID, jobID); err != nil {
		return Descriptor{}, err
	} else if found {
		return existing.Descriptor(), nil
	}
	data, err := s.fetcher.Fetch(ctx, sourceURL, maxBytes[KindVideo])
	if err != nil {
		return Descriptor{}, fmt.Errorf("%w: %v", ErrNotUploaded, err)
	}
	return s.StoreVideo(ctx, userID, jobID, name, data)
}

// ReplaceVideo puts new video bytes in place of a job's stored copy, keeping
// its id, so everything that already points at the clip plays the new one. A
// job with no stored copy yet gets one, and a later copy of that job finds it.
func (s *Service) ReplaceVideo(ctx context.Context, userID, jobID, name string, data []byte) (Descriptor, error) {
	mime, err := safenet.SniffVideo(data)
	if err != nil {
		return Descriptor{}, ErrUnsupported
	}
	existing, found, err := s.store.FindByJob(ctx, userID, jobID)
	if err != nil {
		return Descriptor{}, err
	}
	if !found {
		if _, err := s.StoreVideo(ctx, userID, jobID, name, data); err != nil {
			return Descriptor{}, err
		}
		if existing, found, err = s.store.FindByJob(ctx, userID, jobID); err != nil || !found {
			return Descriptor{}, ErrNotFound
		}
		if existing.Size == int64(len(data)) {
			return existing.Descriptor(), nil
		}
	}
	if err := s.storage.Upload(ctx, Bucket, existing.Path, mime, data); err != nil {
		return Descriptor{}, err
	}
	if err := s.store.MarkReady(ctx, existing.ID, int64(len(data))); err != nil {
		return Descriptor{}, err
	}
	existing.Size = int64(len(data))
	return existing.Descriptor(), nil
}

// StoreVideo saves video bytes already in hand as the user's own file. Storing
// the same job twice returns the first copy.
func (s *Service) StoreVideo(ctx context.Context, userID, jobID, name string, data []byte) (Descriptor, error) {
	if existing, found, err := s.store.FindByJob(ctx, userID, jobID); err != nil {
		return Descriptor{}, err
	} else if found {
		return existing.Descriptor(), nil
	}
	mime, err := safenet.SniffVideo(data)
	if err != nil {
		return Descriptor{}, ErrUnsupported
	}
	name = cleanName(name)
	if name == "" {
		name = "Video"
	}
	id := uuid.NewString()
	p := userID + "/" + id + extensions[mime]
	if err := s.storage.Upload(ctx, Bucket, p, mime, data); err != nil {
		return Descriptor{}, err
	}
	item, err := s.store.Create(ctx, Item{ID: id, UserID: userID, Kind: KindVideo, Name: name, MIME: mime, Size: int64(len(data)), Path: p, SourceJobID: jobID})
	if err != nil {
		return Descriptor{}, err
	}
	if err := s.store.MarkReady(ctx, item.ID, item.Size); err != nil {
		return Descriptor{}, err
	}
	item.Ready = true
	return item.Descriptor(), nil
}
