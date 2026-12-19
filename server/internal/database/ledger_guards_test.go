package database

import (
	"context"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

func ledgerFixture(t *testing.T) (*pgxpool.Pool, *credits.Service, string) {
	t.Helper()
	pool := testPool(t)
	userID := uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(context.Background(), userID, "l@example.com", "L"); err != nil {
		t.Fatal(err)
	}
	svc := credits.NewService(NewCreditStore(pool))
	if _, err := svc.Grant(context.Background(), userID, 100, "test:"+userID, "test"); err != nil {
		t.Fatal(err)
	}
	return pool, svc, userID
}

func TestTheCreditLedgerRefusesEditsAndDeletes(t *testing.T) {
	pool, _, userID := ledgerFixture(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `update public.credit_ledger set amount = 999 where user_id = $1`, userID); err == nil {
		t.Fatal("a ledger row was edited")
	}
	if _, err := pool.Exec(ctx, `delete from public.credit_ledger where user_id = $1`, userID); err == nil {
		t.Fatal("a ledger row was deleted")
	}
	var n int
	if err := pool.QueryRow(ctx, `select count(*) from public.credit_ledger where user_id = $1 and amount = 100`, userID).Scan(&n); err != nil || n != 1 {
		t.Fatalf("the original row changed: %d rows, err %v", n, err)
	}
}

func TestAProfileWithCreditHistoryCannotBeHardDeleted(t *testing.T) {
	pool, _, userID := ledgerFixture(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `delete from public.profiles where id = $1`, userID); err == nil {
		t.Fatal("deleting the profile took its credit history with it")
	}
	var n int
	if err := pool.QueryRow(ctx, `select count(*) from public.credit_ledger where user_id = $1`, userID).Scan(&n); err != nil || n != 1 {
		t.Fatalf("ledger rows = %d, err %v", n, err)
	}
}

func TestTheLedgerCheckFindsABalanceThatDoesNotMatchItsHistory(t *testing.T) {
	pool, svc, userID := ledgerFixture(t)
	ctx := context.Background()
	store := NewCreditStore(pool)
	if _, err := svc.Adjust(ctx, userID, -30, "adj:"+uuid.NewString(), "test", ""); err != nil {
		t.Fatal(err)
	}
	if found, err := store.LedgerMismatches(ctx, 10); err != nil || len(found) != 0 {
		t.Fatalf("balances written through the ledger must agree: %v %v", found, err)
	}
	if _, err := pool.Exec(ctx, `update public.credit_balances set balance = balance + 500 where user_id = $1`, userID); err != nil {
		t.Fatal(err)
	}
	found, err := store.LedgerMismatches(ctx, 10)
	if err != nil || len(found) != 1 || found[0].UserID != userID || found[0].Balance != 570 || found[0].LedgerSum != 70 {
		t.Fatalf("want one mismatch 570 vs 70 for the member, got %+v err %v", found, err)
	}
}
