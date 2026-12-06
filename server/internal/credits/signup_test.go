package credits

import (
	"context"
	"testing"
)

func welcome(t *testing.T) (*Service, *memStore) {
	t.Helper()
	m := newMem()
	m.settings = map[string]int{SettingSignupGrant: 25}
	return NewService(m), m
}

func TestWelcomeCreditsAreGivenOncePerEmailEvenAfterTheAccountIsDeleted(t *testing.T) {
	svc, m := welcome(t)
	ctx := context.Background()
	if err := svc.SignupGrant(ctx, "first-account", "sam@example.com"); err != nil {
		t.Fatal(err)
	}
	// The person deletes the account and signs up again: a new account, the same address.
	if err := svc.SignupGrant(ctx, "second-account", "sam@example.com"); err != nil {
		t.Fatal(err)
	}
	if m.balance["first-account"] != 25 || m.balance["second-account"] != 0 {
		t.Fatalf("welcome credits were given twice: %v", m.balance)
	}
}

func TestTheSameInboxWrittenAnotherWayIsTheSameEmail(t *testing.T) {
	svc, m := welcome(t)
	ctx := context.Background()
	for i, email := range []string{"sam@example.com", " Sam@Example.com ", "sam+1@example.com", "s.a.m@gmail.com", "sam+x@googlemail.com", "sam@gmail.com"} {
		if err := svc.SignupGrant(ctx, string(rune('a'+i)), email); err != nil {
			t.Fatal(err)
		}
	}
	// sam@example.com once, and the one Gmail inbox once.
	if total := sum(m.balance); total != 50 {
		t.Fatalf("total welcome credits = %d, want 50: %v", total, m.balance)
	}
}

func TestAnInterruptedWelcomeGrantIsFinishedOnTheNextRequest(t *testing.T) {
	svc, m := welcome(t)
	ctx := context.Background()
	// The address was recorded for this account, but the credits never landed.
	m.signups = map[string]string{emailKey("sam@example.com"): "first-account"}
	if err := svc.SignupGrant(ctx, "first-account", "sam@example.com"); err != nil {
		t.Fatal(err)
	}
	if err := svc.SignupGrant(ctx, "first-account", "sam@example.com"); err != nil {
		t.Fatal(err)
	}
	if m.balance["first-account"] != 25 {
		t.Fatalf("balance = %d, want 25", m.balance["first-account"])
	}
}

func TestTheStoredEmailKeyDoesNotContainTheAddress(t *testing.T) {
	if key := emailKey("sam@example.com"); len(key) != 64 || key == "sam@example.com" {
		t.Fatalf("key = %q", key)
	}
}

func sum(m map[string]int) int {
	total := 0
	for _, v := range m {
		total += v
	}
	return total
}
