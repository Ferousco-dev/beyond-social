package httpserver

import (
	"context"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
)

type fakeUsage struct {
	plan credits.Plan
}

func (f *fakeUsage) Info(context.Context) (credits.PlanInfo, error) {
	return credits.PlanInfo{FreeCredits: 300}, nil
}
func (f *fakeUsage) PlanOf(context.Context, string) (credits.Plan, error) { return f.plan, nil }
