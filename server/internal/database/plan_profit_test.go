package database

import (
	"context"
	"testing"
)

// The client keeps at least S$80 of every month of every plan, paid by card,
// with every credit used. Costs are from docs/client-comments-dec-2026/pricing-jan-2027.md.
func TestEveryPlanLeavesTheClientEightyDollars(t *testing.T) {
	const videoCredits, videoCost, cardShare, cardFee = 390, 9.30, 0.041, 0.50
	rows, err := testPool(t).Query(context.Background(), `select id, credits_per_month, month_cents, year_cents from public.plans where id in ('starter', 'creator', 'studio')`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	seen := 0
	for rows.Next() {
		var id string
		var credits, month, year int
		if err := rows.Scan(&id, &credits, &month, &year); err != nil {
			t.Fatal(err)
		}
		seen++
		if videos := credits / videoCredits; id == "starter" && videos < 5 {
			t.Errorf("starter holds %d videos of 30 seconds, want at least 5", videos)
		}
		making := float64(credits) / videoCredits * videoCost
		for name, cents := range map[string]float64{"month": float64(month), "year": float64(year) / 12} {
			if keeps := cents/100*(1-cardShare) - cardFee - making; keeps < 80 {
				t.Errorf("%s by the %s keeps S$%.2f, want at least S$80", id, name, keeps)
			}
		}
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if seen != 3 {
		t.Fatalf("found %d plans, want 3", seen)
	}
}
