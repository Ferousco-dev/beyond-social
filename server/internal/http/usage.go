package httpserver

import (
	"context"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
)

// UsageService is what the plan and usage endpoints need.
type UsageService interface {
	PlanOf(ctx context.Context, userID string) (credits.Plan, error)
	Info(ctx context.Context) (credits.PlanInfo, error)
}
