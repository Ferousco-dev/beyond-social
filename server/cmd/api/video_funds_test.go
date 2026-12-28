package main

import (
	"context"
	"math"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/funds"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
)

type listedCosts map[string]float64

func (l listedCosts) UnitCost(_ context.Context, action string) (string, float64, bool, error) {
	usd, ok := l[action]
	return "kie", usd, ok, nil
}

func TestAVideoIsPricedAtTheDearestModelItMayUse(t *testing.T) {
	costs := listedCosts{"video_generate_seedance2_second": 0.205, "video_generate_seedance2_mini_second": 0.041, "talking_photo_second": 0.11}
	engines := []string{generate.EngineSeedance2Mini, generate.EngineSeedance2}
	got, err := videoPrice(context.Background(), costs, engines, funds.Need{ClipSeconds: 15, TalkSeconds: 10})
	if err != nil || math.Abs(got-(15*41+10*22)) > 0.01 {
		t.Fatalf("priced at %.2f credits: %v", got, err)
	}
}
