package main

import (
	"context"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
)

type rates map[string]int

func (r rates) Quote(_ context.Context, action string) (int, error) {
	return r[action], nil
}

func TestThePriceShownIsTheDearestModelGeminiMayChoose(t *testing.T) {
	prices := rates{"video_generate_second": 6, credits.ActionSeedanceSecond: 9, credits.ActionHappyWanSecond: 14}
	got, err := quoteMost(context.Background(), prices, []string{generate.EngineKling3, generate.EngineHappyWan, generate.EngineSeedance}, 10, false, false)
	if err != nil || got != 140 {
		t.Fatalf("a person is never charged more than shown: got %d, want 140 (%v)", got, err)
	}
}

func TestAReferenceVideoDoublesThePriceShownOnlyForSeedance(t *testing.T) {
	prices := rates{"video_generate_second": 6, credits.ActionSeedanceSecond: 9}
	got, err := quoteMost(context.Background(), prices, []string{generate.EngineKling3, generate.EngineSeedance}, 10, false, true)
	if err != nil || got != 180 {
		t.Fatalf("Seedance shown a reference costs double: got %d, want 180 (%v)", got, err)
	}
	got, _ = quoteMost(context.Background(), prices, []string{generate.EngineKling3}, 10, false, true)
	if got != 60 {
		t.Fatalf("Kling never sees the reference, so it is not doubled: got %d, want 60", got)
	}
}
