// Package onboarding is what a person tells us about themselves. An account
// needs only a name and a phone. Their face, voice and home are added when they
// make a video, and each one is kept only when the file is really saved.
package onboarding

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
)

const (
	// MinPhotos is how many photos of a home a video needs to show real rooms.
	MinPhotos = 3
	// MaxPhotos keeps one home small enough to scan.
	MaxPhotos = 20
	// MaxVideos is how many walk-throughs one home can hold.
	MaxVideos = 5
	// MaxFilesAtOnce bounds the work of one request.
	MaxFilesAtOnce = 4

	maxName, maxAbout, maxIndustry = 40, 500, 80
	labelTries                     = 40
)

var (
	ErrInvalid    = errors.New("invalid setup details")
	ErrConsent    = errors.New("permission is needed to use a face or a voice")
	ErrUnfinished = errors.New("setup is not finished")
	ErrNoHome     = errors.New("add the home first")
)

// Slot is one thing a file can be during setup.
type Slot string

// slots are the parts of a person a file can be. Both need their permission.
var slots = map[Slot]assetlib.Kind{"face": assetlib.KindFace, "voice": assetlib.KindVoice}

// Record is what the database knows about one person's setup.
type Record struct {
	Name, Phone                                       string
	PersonGroup, HomeGroup                            string
	HomeName, About                                   string
	Done                                              bool
	NameOK, PhoneOK, FaceOK, VoiceOK, HomeOK, AboutOK bool
}

// Store persists setup. *database.OnboardingStore satisfies it.
type Store interface {
	Load(ctx context.Context, userID string) (Record, error)
	SavePerson(ctx context.Context, userID, name, phone string) (groupID string, err error)
	SaveIndustry(ctx context.Context, userID, industry string) error
	SaveHome(ctx context.Context, userID, name, about string) (groupID string, err error)
	// Finish marks setup done in one statement that checks the name and phone itself.
	Finish(ctx context.Context, userID string) (bool, error)
}

// Library files the uploads. *assetlib.Service satisfies it.
type Library interface {
	List(ctx context.Context, userID string) ([]assetlib.Asset, error)
	Create(ctx context.Context, userID string, kind assetlib.Kind, label, mediaID string) (assetlib.Asset, error)
	Consent(ctx context.Context, userID, id string) (assetlib.Asset, error)
	Assign(ctx context.Context, userID, assetID, groupID string) (assetlib.Asset, error)
	Relabel(ctx context.Context, userID, id, label string) (assetlib.Asset, error)
	Delete(ctx context.Context, userID, id string) error
}

type File struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	URL   string `json:"url"`
}

// State is what the setup screens show, and what is still missing.
type State struct {
	Done     bool     `json:"done"`
	Missing  []string `json:"missing"`
	Name     string   `json:"name"`
	Phone    string   `json:"phone"`
	Face     *File    `json:"face"`
	Voice    *File    `json:"voice"`
	HomeName string   `json:"home_name"`
	About    string   `json:"about"`
	Photos   []File   `json:"photos"`
	Videos   []File   `json:"videos"`
}

type Service struct {
	store   Store
	library Library
}

func NewService(store Store, library Library) *Service {
	return &Service{store: store, library: library}
}

func (s *Service) State(ctx context.Context, userID string) (State, error) {
	rec, err := s.store.Load(ctx, userID)
	if err != nil {
		return State{}, err
	}
	assets, err := s.library.List(ctx, userID)
	if err != nil {
		return State{}, err
	}
	state := State{
		Done: rec.Done, Missing: missing(rec), Name: rec.Name, Phone: rec.Phone,
		HomeName: rec.HomeName, About: rec.About, Photos: []File{}, Videos: []File{},
	}
	for _, a := range assets {
		file := File{ID: a.ID, Label: a.Label, URL: a.URL}
		inHome := a.GroupID != nil && *a.GroupID == rec.HomeGroup
		switch {
		case a.Kind == assetlib.KindFace && a.ConsentAt != nil && state.Face == nil:
			state.Face = &file
		case a.Kind == assetlib.KindVoice && a.ConsentAt != nil && state.Voice == nil:
			state.Voice = &file
		case inHome && a.Kind == assetlib.KindEnvironment && a.FileKind == "image":
			state.Photos = append(state.Photos, file)
		case inHome && a.Kind == assetlib.KindEnvironment && a.FileKind == "video":
			state.Videos = append(state.Videos, file)
		}
	}
	// The library lists the newest first. Files stay in the order they were added.
	slices.Reverse(state.Photos)
	slices.Reverse(state.Videos)
	return state, nil
}

func missing(rec Record) []string {
	out := []string{}
	for _, part := range []struct {
		name string
		ok   bool
	}{{"name", rec.NameOK}, {"phone", rec.PhoneOK}, {"face", rec.FaceOK}, {"voice", rec.VoiceOK}, {"photos", rec.HomeOK}, {"about", rec.AboutOK}} {
		if !part.ok {
			out = append(out, part.name)
		}
	}
	return out
}

var phonePattern = regexp.MustCompile(`^\+?[0-9][0-9 ().-]{6,19}$`)

func (s *Service) SavePerson(ctx context.Context, userID, name, phone string) error {
	name, err := line(name, "name", 1, maxName)
	if err != nil {
		return err
	}
	phone = strings.TrimSpace(phone)
	if !phonePattern.MatchString(phone) {
		return fmt.Errorf("%w: enter a valid phone number", ErrInvalid)
	}
	_, err = s.store.SavePerson(ctx, userID, name, phone)
	return err
}

// SaveIndustry keeps what kind of business the person has. The ideas they are
// offered and the scripts written for them follow it.
func (s *Service) SaveIndustry(ctx context.Context, userID, industry string) error {
	industry, err := line(industry, "industry", 1, maxIndustry)
	if err != nil {
		return err
	}
	return s.store.SaveIndustry(ctx, userID, industry)
}

func (s *Service) SaveHome(ctx context.Context, userID, name, about string) error {
	name, err := line(name, "property name", 1, maxName)
	if err != nil {
		return err
	}
	about = strings.TrimSpace(about)
	if utf8.RuneCountInString(about) > maxAbout {
		return fmt.Errorf("%w: keep the notes under %d characters", ErrInvalid, maxAbout)
	}
	_, err = s.store.SaveHome(ctx, userID, name, about)
	return err
}

// AddFile files one upload. A face or voice is kept only with permission,
// which is recorded with it.
func (s *Service) AddFile(ctx context.Context, userID string, slot Slot, mediaID string, permission bool) error {
	kind, ok := slots[slot]
	if !ok {
		return fmt.Errorf("%w: unknown kind of file", ErrInvalid)
	}
	if !permission {
		return ErrConsent
	}
	rec, err := s.store.Load(ctx, userID)
	if err != nil {
		return err
	}
	if rec.PersonGroup == "" || rec.Name == "" {
		return fmt.Errorf("%w: add your name first", ErrInvalid)
	}
	_, err = s.file(ctx, userID, kind, rec.Name, mediaID, rec.PersonGroup)
	return err
}

// homeFiles is what a home can hold, with the name a file has until the person
// names it, and how many of each.
var homeFiles = map[string]struct {
	label string
	most  int
}{"photo": {"Photo", MaxPhotos}, "video": {"Video", MaxVideos}}

// AddHomeFiles files photos or videos of the home. The person names each one
// afterwards with NameFile.
func (s *Service) AddHomeFiles(ctx context.Context, userID, kind string, mediaIDs []string) error {
	files, ok := homeFiles[kind]
	if !ok {
		return fmt.Errorf("%w: unknown kind of file", ErrInvalid)
	}
	if len(mediaIDs) == 0 || len(mediaIDs) > MaxFilesAtOnce {
		return fmt.Errorf("%w: send 1 to %d files at a time", ErrInvalid, MaxFilesAtOnce)
	}
	state, err := s.State(ctx, userID)
	if err != nil {
		return err
	}
	rec, err := s.store.Load(ctx, userID)
	if err != nil {
		return err
	}
	if rec.HomeGroup == "" {
		return ErrNoHome
	}
	have := map[string]int{"photo": len(state.Photos), "video": len(state.Videos)}
	if have[kind]+len(mediaIDs) > files.most || have["photo"]+have["video"]+len(mediaIDs) > MaxPhotos+MaxVideos {
		return fmt.Errorf("%w: a property holds up to %d %ss", ErrInvalid, files.most, kind)
	}
	for _, id := range mediaIDs {
		if _, err := s.file(ctx, userID, assetlib.KindEnvironment, files.label, id, rec.HomeGroup); err != nil {
			return err
		}
	}
	return nil
}

// NameFile gives one of the person's files the name they typed. The script
// reads it, so "Master bedroom" is how a video knows what it is showing. A
// name already in use gets a number, so two bedrooms can both be "Bedroom".
func (s *Service) NameFile(ctx context.Context, userID, id, name string) error {
	name, err := line(name, "name", 1, maxName)
	if err != nil {
		return err
	}
	for n := 1; n <= labelTries; n++ {
		_, err = s.library.Relabel(ctx, userID, id, numbered(name, n))
		if !errors.Is(err, assetlib.ErrLabelTaken) {
			return err
		}
	}
	return err
}

func numbered(label string, n int) string {
	if n == 1 {
		return label
	}
	return fmt.Sprintf("%s %d", label, n)
}

// Finish closes setup, or returns ErrUnfinished when the name or phone is missing.
func (s *Service) Finish(ctx context.Context, userID string) error {
	ok, err := s.store.Finish(ctx, userID)
	if err != nil {
		return err
	}
	if !ok {
		return ErrUnfinished
	}
	return nil
}

// file saves an upload under the first free label ("Bedroom", "Bedroom 2").
// An asset that could not be completed is removed, so none is left half filed.
func (s *Service) file(ctx context.Context, userID string, kind assetlib.Kind, label, mediaID, group string) (assetlib.Asset, error) {
	for n := 1; n <= labelTries; n++ {
		asset, err := s.library.Create(ctx, userID, kind, numbered(label, n), mediaID)
		if errors.Is(err, assetlib.ErrLabelTaken) {
			continue
		}
		if err != nil {
			return assetlib.Asset{}, err
		}
		if kind.NeedsConsent() {
			_, err = s.library.Consent(ctx, userID, asset.ID)
		}
		if err == nil {
			asset, err = s.library.Assign(ctx, userID, asset.ID, group)
		}
		if err != nil {
			return assetlib.Asset{}, errors.Join(err, s.library.Delete(context.WithoutCancel(ctx), userID, asset.ID))
		}
		return asset, nil
	}
	return assetlib.Asset{}, assetlib.ErrLabelTaken
}

func line(value, what string, least, most int) (string, error) {
	value = strings.Join(strings.Fields(value), " ")
	if n := utf8.RuneCountInString(value); n < least || n > most || strings.ContainsFunc(value, unicode.IsControl) {
		if least > 0 && n == 0 {
			return "", fmt.Errorf("%w: add a %s", ErrInvalid, what)
		}
		return "", fmt.Errorf("%w: keep the %s under %d characters", ErrInvalid, what, most)
	}
	return value, nil
}
