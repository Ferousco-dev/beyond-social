package database

import (
	"context"
	"errors"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/Ferousco-dev/beyond-social/server/internal/onboarding"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ownFiles struct{ store *MediaStore }

func (f ownFiles) Resolve(ctx context.Context, userID string, ids []string) ([]media.Item, error) {
	out := make([]media.Item, 0, len(ids))
	for _, id := range ids {
		item, err := f.store.Get(ctx, userID, id)
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, nil
}
func (ownFiles) ViewURL(_ context.Context, _, id string) (string, error) { return "link-" + id, nil }

func setupFixture(t *testing.T) (*pgxpool.Pool, *onboarding.Service, string, func(kind media.Kind, mime string) string) {
	t.Helper()
	pool := testPool(t)
	files, user := NewMediaStore(pool), uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(t.Context(), user, user+"@example.com", ""); err != nil {
		t.Fatal(err)
	}
	library := NewAssetLibraryStore(pool)
	svc := onboarding.NewService(NewOnboardingStore(pool), assetlib.NewService(library, ownFiles{files}).WithGroups(library))
	upload := func(kind media.Kind, mime string) string {
		id := uuid.NewString()
		if _, err := files.Create(t.Context(), media.Item{ID: id, UserID: user, Kind: kind, Name: "f", MIME: mime, Size: 1, Path: user + "/" + id}); err != nil {
			t.Fatal(err)
		}
		return id
	}
	return pool, svc, user, upload
}

func TestAnAccountIsReadyWithANameAndAPhoneOnly(t *testing.T) {
	_, svc, user, _ := setupFixture(t)
	ctx := t.Context()
	if err := svc.Finish(ctx, user); err != onboarding.ErrUnfinished {
		t.Fatalf("an account with no name or phone was finished: %v", err)
	}
	if err := svc.SavePerson(ctx, user, "Alvin", "+65 8123 4567"); err != nil {
		t.Fatal(err)
	}
	if err := svc.Finish(ctx, user); err != nil {
		t.Fatalf("a face, a voice or a property was asked for at sign-up: %v", err)
	}
	state, err := svc.State(ctx, user)
	if err != nil || !state.Done || !slices.Equal(state.Missing, []string{"face", "voice", "photos", "about"}) {
		t.Fatalf("what a video still needs is not said: %+v %v", state, err)
	}
}

func TestWhatAVideoNeedsIsNamedUntilItIsSaved(t *testing.T) {
	pool, svc, user, upload := setupFixture(t)
	ctx := t.Context()
	photo := func() string { return upload(media.KindImage, "image/jpeg") }
	do := func(what string, err error) {
		t.Helper()
		if err != nil {
			t.Fatalf("%s: %v", what, err)
		}
	}
	stillMissing := func(want ...string) {
		t.Helper()
		state, err := svc.State(ctx, user)
		if err != nil || !slices.Equal(state.Missing, want) || state.Done {
			t.Fatalf("missing = %v done=%v (%v), want %v", state.Missing, state.Done, err, want)
		}
	}

	stillMissing("name", "phone", "face", "voice", "photos", "about")
	do("person", svc.SavePerson(ctx, user, "Alvin", "+65 8123 4567"))
	stillMissing("face", "voice", "photos", "about")
	if err := svc.AddFile(ctx, user, "face", photo(), false); err != onboarding.ErrConsent {
		t.Fatalf("a face was kept without permission: %v", err)
	}
	do("face", svc.AddFile(ctx, user, "face", photo(), true))
	stillMissing("voice", "photos", "about")
	do("home", svc.SaveHome(ctx, user, "YX home", ""))
	do("two photos", svc.AddHomeFiles(ctx, user, "photo", []string{photo(), photo()}))
	stillMissing("voice", "photos", "about")
	do("about", svc.SaveHome(ctx, user, "YX home", "Two minutes from Yew Tee MRT"))
	stillMissing("voice", "photos")
	do("about cleared", svc.SaveHome(ctx, user, "YX home", ""))
	do("third photo", svc.AddHomeFiles(ctx, user, "photo", []string{photo()}))
	stillMissing("voice", "about")
	do("about again", svc.SaveHome(ctx, user, "YX home", "Two minutes from Yew Tee MRT"))
	stillMissing("voice")
	do("voice", svc.AddFile(ctx, user, "voice", upload(media.KindAudio, "audio/wav"), true))
	do("finish", svc.Finish(ctx, user))

	state, err := svc.State(ctx, user)
	if err != nil || !state.Done || len(state.Missing) != 0 || len(state.Photos) != 3 || state.Face == nil {
		t.Fatalf("state = %+v, %v", state, err)
	}
	labels := []string{state.Photos[0].Label, state.Photos[1].Label, state.Photos[2].Label}
	if !slices.Equal(labels, []string{"Photo", "Photo 2", "Photo 3"}) {
		t.Fatalf("names = %v", labels)
	}
	for _, photo := range state.Photos[:2] {
		do("name", svc.NameFile(ctx, user, photo.ID, "Bedroom"))
	}
	do("video", svc.AddHomeFiles(ctx, user, "video", []string{upload(media.KindVideo, "video/mp4")}))
	state, err = svc.State(ctx, user)
	if err != nil || state.Photos[0].Label != "Bedroom" || state.Photos[1].Label != "Bedroom 2" || len(state.Photos) != 3 || len(state.Videos) != 1 {
		t.Fatalf("after naming = %+v, %v", state, err)
	}
	if err := svc.NameFile(ctx, uuid.NewString(), state.Photos[0].ID, "Mine"); err == nil {
		t.Fatal("someone else renamed a file")
	}
	p, err := NewProfileStore(pool).Ensure(ctx, user, "", "")
	if err != nil || p.SetupDoneAt == nil {
		t.Fatalf("the account does not show setup as done: %v", err)
	}
}

func TestPhotosAlreadyFiledCountForSomeoneFromBeforeSetup(t *testing.T) {
	pool, svc, user, upload := setupFixture(t)
	ctx, library := t.Context(), NewAssetLibraryStore(pool)
	group, err := library.CreateGroup(ctx, user, "yx home", "")
	if err != nil {
		t.Fatal(err)
	}
	for _, label := range []string{"a", "b", "c"} {
		asset, err := library.Create(ctx, assetlib.Asset{UserID: user, Kind: assetlib.KindEnvironment, Label: label, MediaID: upload(media.KindImage, "image/jpeg")})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := library.Assign(ctx, user, asset.ID, group.ID); err != nil {
			t.Fatal(err)
		}
	}
	state, err := svc.State(ctx, user)
	if err != nil || state.HomeName != "yx home" || slices.Contains(state.Missing, "photos") {
		t.Fatalf("state = %+v, %v", state, err)
	}
}

func TestSavingTheHomeManyTimesAtOnceMakesOneHome(t *testing.T) {
	pool, svc, _, _ := setupFixture(t)
	// Open connections first, or the first save is over before the rest begin.
	var open []*pgxpool.Conn
	for range min(8, int(pool.Config().MaxConns)) {
		conn, err := pool.Acquire(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		open = append(open, conn)
	}
	for _, conn := range open {
		conn.Release()
	}
	for range 10 {
		user := uuid.NewString()
		if _, err := NewProfileStore(pool).Ensure(t.Context(), user, user+"@example.com", ""); err != nil {
			t.Fatal(err)
		}
		var wg sync.WaitGroup
		start := make(chan struct{})
		for i := range 8 {
			wg.Go(func() {
				<-start
				if err := svc.SaveHome(context.Background(), user, "Home "+string(rune('A'+i)), "x"); err != nil {
					t.Error(err)
				}
			})
		}
		close(start)
		wg.Wait()
		var homes int
		if err := pool.QueryRow(t.Context(), `select count(*) from public.library_groups where user_id = $1`, user).Scan(&homes); err != nil || homes != 1 {
			t.Fatalf("homes = %d, %v", homes, err)
		}
	}
}

func TestAnAdminAddressMeansNothingUntilItIsProven(t *testing.T) {
	pool := testPool(t)
	store, id := NewProfileStore(pool).WithAdminEmails([]string{"owner@example.com"}), uuid.NewString()
	if p, err := store.Ensure(t.Context(), id, "owner@example.com", ""); err != nil || p.Role != accounts.RoleUser {
		t.Fatalf("anyone could sign up as the admin: %v %v", p.Role, err)
	}
	if p, err := store.MarkEmailVerified(t.Context(), id); err != nil || p.Role != accounts.RoleAdmin {
		t.Fatalf("the proven admin was not made one: %v %v", p.Role, err)
	}
}

func TestTheIndustryAPersonPicksIsKeptOverTheOneFromSignUp(t *testing.T) {
	pool, svc, user, _ := setupFixture(t)
	ctx, profiles := t.Context(), NewProfileStore(pool)
	atSignUp := accounts.RegistrationDetails{Industry: "Technology & SaaS"}
	if err := profiles.SetRegistrationDetails(ctx, user, atSignUp); err != nil {
		t.Fatal(err)
	}
	if err := svc.SaveIndustry(ctx, user, "  Hospitality & food "); err != nil {
		t.Fatal(err)
	}
	if err := profiles.SetRegistrationDetails(ctx, user, atSignUp); err != nil {
		t.Fatal(err)
	}
	if p, err := profiles.Ensure(ctx, user, user+"@example.com", ""); err != nil || p.Industry != "Hospitality & food" {
		t.Fatalf("the picked industry was not kept: %q %v", p.Industry, err)
	}
	for _, bad := range []string{"", "   ", "a\x07b", strings.Repeat("a", 81)} {
		if err := svc.SaveIndustry(ctx, user, bad); !errors.Is(err, onboarding.ErrInvalid) {
			t.Errorf("industry %q was accepted: %v", bad, err)
		}
	}
}
