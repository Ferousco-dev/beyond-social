package accounts

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

type fakeStore struct{ p Profile }

func (f fakeStore) Ensure(context.Context, string, string, string) (Profile, error) { return f.p, nil }

func (f fakeStore) MarkEmailVerified(context.Context, string) (Profile, error) {
	p, now := f.p, time.Now()
	p.EmailVerifiedAt = &now
	return p, nil
}
func (fakeStore) MarkGranted(context.Context, string) error { return nil }
func (f fakeStore) SetDisplayName(_ context.Context, id, name string) (Profile, error) {
	p := f.p
	p.ID, p.DisplayName = id, name
	return p, nil
}
func (fakeStore) MarkDeleted(context.Context, string) error { return nil }

type countingGranter struct{ calls int }

func (g *countingGranter) SignupGrant(context.Context, string, string) error {
	g.calls++
	return nil
}

func TestActiveGrantsOnlyUntilMarked(t *testing.T) {
	g, verified := &countingGranter{}, time.Now()
	svc := NewService(fakeStore{p: Profile{ID: "u1", EmailVerifiedAt: &verified}}).WithGranter(g)
	if _, err := svc.Active(context.Background(), "u1", "a@b.c", "A"); err != nil || g.calls != 1 {
		t.Fatalf("calls=%d err=%v", g.calls, err)
	}
	granted := time.Now()
	svc = NewService(fakeStore{p: Profile{ID: "u1", EmailVerifiedAt: &verified, GrantedAt: &granted}}).WithGranter(g)
	if _, err := svc.Active(context.Background(), "u1", "a@b.c", "A"); err != nil || g.calls != 1 {
		t.Fatalf("a granted profile must not be granted again: calls=%d", g.calls)
	}
}

func TestActive(t *testing.T) {
	now := time.Now()
	ctx := context.Background()
	if _, err := NewService(fakeStore{Profile{ID: "u"}}).Active(ctx, "u", "e", "n"); err != nil {
		t.Fatalf("a normal account is active: %v", err)
	}
	if _, err := NewService(fakeStore{Profile{SuspendedAt: &now}}).Active(ctx, "u", "e", "n"); !errors.Is(err, ErrSuspended) {
		t.Fatalf("got %v", err)
	}
	// Deleted wins over suspended: a deleted account is gone, whatever else is true of it.
	if _, err := NewService(fakeStore{Profile{SuspendedAt: &now, DeletedAt: &now}}).Active(ctx, "u", "e", "n"); !errors.Is(err, ErrDeleted) {
		t.Fatalf("got %v", err)
	}
}

type registrationStore struct {
	fakeStore
	details RegistrationDetails
}

func (f *registrationStore) SetRegistrationDetails(_ context.Context, _ string, details RegistrationDetails) error {
	f.details = details
	return nil
}

func TestActiveWithDetailsPersistsValidatedSignupFields(t *testing.T) {
	store := &registrationStore{fakeStore: fakeStore{p: Profile{ID: "u1"}}}
	svc := NewService(store)
	_, err := svc.ActiveWithDetails(context.Background(), "u1", "u@example.com", "User", RegistrationDetails{
		Phone: " +1 555 0100 ", BusinessName: " Studio ", Industry: " Retail ",
	})
	if err != nil || store.details != (RegistrationDetails{Phone: "+1 555 0100", BusinessName: "Studio", Industry: "Retail"}) {
		t.Fatalf("details = %+v err=%v", store.details, err)
	}
	if _, err := svc.ActiveWithDetails(context.Background(), "u1", "u@example.com", "User", RegistrationDetails{BusinessName: strings.Repeat("x", 121)}); err != nil {
		t.Fatalf("invalid metadata should not block account access: %v", err)
	}
}

type recordingRemover struct {
	err   error
	asked []string
}

func (r *recordingRemover) RemoveUser(_ context.Context, id string) error {
	r.asked = append(r.asked, id)
	return r.err
}

type deletingStore struct {
	fakeStore
	deleted bool
}

func (d *deletingStore) MarkDeleted(context.Context, string) error {
	d.deleted = true
	return nil
}

func TestRenameChecksTheName(t *testing.T) {
	svc := NewService(fakeStore{p: Profile{ID: "u1"}})
	if p, err := svc.Rename(context.Background(), "u1", "  Ada  "); err != nil || p.DisplayName != "Ada" {
		t.Fatalf("%+v %v", p, err)
	}
	for _, bad := range []string{"", "   ", strings.Repeat("a", 81), "bad\x00name"} {
		if _, err := svc.Rename(context.Background(), "u1", bad); !errors.Is(err, ErrInvalidName) {
			t.Errorf("%q accepted: %v", bad, err)
		}
	}
}

func TestDeletingNeedsTheEmailAndRemovesTheSignInFirst(t *testing.T) {
	store, remover := &deletingStore{}, &recordingRemover{}
	svc := NewService(store)
	ctx := context.Background()
	if err := svc.Delete(ctx, "u1", "a@b.c", "wrong@b.c", remover); !errors.Is(err, ErrConfirmMismatch) || store.deleted || len(remover.asked) != 0 {
		t.Fatalf("a wrong email went ahead: %v deleted=%v asked=%v", err, store.deleted, remover.asked)
	}
	if err := svc.Delete(ctx, "u1", "", "", remover); !errors.Is(err, ErrConfirmMismatch) {
		t.Fatalf("an empty email: %v", err)
	}
	remover.err = errors.New("auth is down")
	if err := svc.Delete(ctx, "u1", "a@b.c", "A@B.C", remover); err == nil || store.deleted {
		t.Fatalf("a failed sign-in removal still deleted the profile: %v deleted=%v", err, store.deleted)
	}
	remover.err = nil
	if err := svc.Delete(ctx, "u1", "a@b.c", " A@B.C ", remover); err != nil || !store.deleted {
		t.Fatalf("delete: %v deleted=%v", err, store.deleted)
	}
}

func TestWelcomeCreditsWaitForAProvenEmail(t *testing.T) {
	g, ctx := &countingGranter{}, context.Background()
	svc := NewService(fakeStore{p: Profile{ID: "u1"}}).WithGranter(g)
	p, err := svc.ActiveWithDetails(ctx, "u1", "a@b.c", "A", RegistrationDetails{})
	if err != nil || g.calls != 0 || p.EmailVerifiedAt != nil {
		t.Fatalf("an unproven address earned credits: calls=%d verified=%v err=%v", g.calls, p.EmailVerifiedAt, err)
	}
	p, err = svc.ActiveWithDetails(ctx, "u1", "a@b.c", "A", RegistrationDetails{EmailProven: true})
	if err != nil || g.calls != 1 || p.EmailVerifiedAt == nil {
		t.Fatalf("a code from the inbox was not counted at once: calls=%d verified=%v err=%v", g.calls, p.EmailVerifiedAt, err)
	}
}
