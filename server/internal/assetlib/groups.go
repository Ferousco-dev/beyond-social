package assetlib

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	maxGroupName = 40
	// MaxGroups keeps the picker short enough to scan.
	MaxGroups = 50
)

var (
	ErrGroupNotFound  = errors.New("group not found")
	ErrGroupNameTaken = errors.New("you already have a group with that name")
	ErrTooManyGroups  = errors.New("too many groups")
)

// MaxGroupNotes is how long the notes about one group can be.
const MaxGroupNotes = 500

// Group is a named set of library assets, such as one person or one product.
type Group struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	// Kind is "person" for the face and voice saved at setup, which every other
	// group shares, "place" for the home added there, and empty otherwise.
	Kind string `json:"kind"`
	// About is what the person noted about it: the facts a script may use.
	About string `json:"about"`
	// SharedVoice says it speaks in the voice saved at setup, unless it has its own.
	SharedVoice bool `json:"shared_voice"`
	// Reference is a video whose camera and movement its videos follow. The one
	// on the "person" group is shared by every group without its own.
	Reference *Reference `json:"reference"`
	// SharedReference says it follows the shared reference, unless it has its own.
	SharedReference bool      `json:"shared_reference"`
	CreatedAt       time.Time `json:"created_at"`
}

// Reference is a saved link to a video. It is watched and put into words; the
// video itself is never sent to a video model.
type Reference struct {
	URL string `json:"url"`
	// Key names the watch, so using it again pays nothing more.
	Key string `json:"key"`
	// MediaID is our copy, for playing it. Empty for YouTube, which gives no file.
	MediaID string `json:"media_id,omitempty"`
}

// GroupStore persists groups and which group each asset is in. Every method
// is scoped to the user, so a group or asset of someone else reads as not found.
type GroupStore interface {
	ListGroups(ctx context.Context, userID string) ([]Group, error)
	CreateGroup(ctx context.Context, userID, name string) (Group, error)
	RenameGroup(ctx context.Context, userID, id, name string) (Group, error)
	NoteGroup(ctx context.Context, userID, id, about string) (Group, error)
	ShareVoice(ctx context.Context, userID, id string, shared bool) (Group, error)
	// SaveReference puts a reference on a group and returns every group, since
	// the first one saved is shared by all of them.
	SaveReference(ctx context.Context, userID, id string, ref Reference) ([]Group, error)
	// RemoveReference takes away the reference saved on this group itself.
	RemoveReference(ctx context.Context, userID, id string) (Group, error)
	ShareReference(ctx context.Context, userID, id string, shared bool) (Group, error)
	DeleteGroup(ctx context.Context, userID, id string) error
	// Assign puts an asset in a group, or takes it out of any when groupID is empty.
	Assign(ctx context.Context, userID, assetID, groupID string) (Asset, error)
}

// WithGroups lets the service file assets into groups.
func (s *Service) WithGroups(g GroupStore) *Service {
	s.groups = g
	return s
}

func (s *Service) ListGroups(ctx context.Context, userID string) ([]Group, error) {
	if s.groups == nil {
		return []Group{}, nil
	}
	return s.groups.ListGroups(ctx, userID)
}

func (s *Service) CreateGroup(ctx context.Context, userID, name string) (Group, error) {
	if s.groups == nil {
		return Group{}, fmt.Errorf("%w: groups are not available", ErrInvalid)
	}
	name, err := cleanGroupName(name)
	if err != nil {
		return Group{}, err
	}
	existing, err := s.groups.ListGroups(ctx, userID)
	if err != nil {
		return Group{}, err
	}
	if len(existing) >= MaxGroups {
		return Group{}, fmt.Errorf("%w: you can have up to %d groups", ErrTooManyGroups, MaxGroups)
	}
	return s.groups.CreateGroup(ctx, userID, name)
}

func (s *Service) RenameGroup(ctx context.Context, userID, id, name string) (Group, error) {
	if s.groups == nil {
		return Group{}, ErrGroupNotFound
	}
	name, err := cleanGroupName(name)
	if err != nil {
		return Group{}, err
	}
	return s.groups.RenameGroup(ctx, userID, id, name)
}

// NoteGroup saves the person's notes about a group. Empty clears them.
func (s *Service) NoteGroup(ctx context.Context, userID, id, about string) (Group, error) {
	if s.groups == nil {
		return Group{}, ErrGroupNotFound
	}
	about = strings.TrimSpace(about)
	if utf8.RuneCountInString(about) > MaxGroupNotes {
		return Group{}, fmt.Errorf("%w: notes run up to %d characters", ErrInvalid, MaxGroupNotes)
	}
	return s.groups.NoteGroup(ctx, userID, id, about)
}

// ShareVoice puts the voice saved at setup on one group, or takes it off that group only.
func (s *Service) ShareVoice(ctx context.Context, userID, id string, shared bool) (Group, error) {
	if s.groups == nil {
		return Group{}, ErrGroupNotFound
	}
	return s.groups.ShareVoice(ctx, userID, id, shared)
}

// SaveReference puts a reference on one group. The first one anyone saves is
// shared by every group; after that a group is given its own.
func (s *Service) SaveReference(ctx context.Context, userID, id string, ref Reference) ([]Group, error) {
	if s.groups == nil {
		return nil, ErrGroupNotFound
	}
	if n := len(ref.Key); n < 8 || n > 128 || ref.URL == "" || len(ref.URL) > 2000 {
		return nil, fmt.Errorf("%w: that video could not be saved", ErrInvalid)
	}
	return s.groups.SaveReference(ctx, userID, id, ref)
}

// RemoveReference takes away the reference saved on this group itself.
func (s *Service) RemoveReference(ctx context.Context, userID, id string) (Group, error) {
	if s.groups == nil {
		return Group{}, ErrGroupNotFound
	}
	return s.groups.RemoveReference(ctx, userID, id)
}

// ShareReference puts the shared reference on one group, or takes it off that group only.
func (s *Service) ShareReference(ctx context.Context, userID, id string, shared bool) (Group, error) {
	if s.groups == nil {
		return Group{}, ErrGroupNotFound
	}
	return s.groups.ShareReference(ctx, userID, id, shared)
}

// DeleteGroup removes the group only; its assets stay in the library, ungrouped.
func (s *Service) DeleteGroup(ctx context.Context, userID, id string) error {
	if s.groups == nil {
		return ErrGroupNotFound
	}
	return s.groups.DeleteGroup(ctx, userID, id)
}

// Assign files an asset into one of the person's groups, or out of any.
func (s *Service) Assign(ctx context.Context, userID, assetID, groupID string) (Asset, error) {
	if s.groups == nil {
		return Asset{}, ErrGroupNotFound
	}
	return s.groups.Assign(ctx, userID, assetID, strings.TrimSpace(groupID))
}

func cleanGroupName(name string) (string, error) {
	name = strings.Join(strings.Fields(name), " ")
	if name == "" || utf8.RuneCountInString(name) > maxGroupName {
		return "", fmt.Errorf("%w: group names run 1 to %d characters", ErrInvalid, maxGroupName)
	}
	return name, nil
}
