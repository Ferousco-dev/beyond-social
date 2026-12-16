package httpserver

import (
	"context"
	"errors"
	"math"
	"net/http"
	"strconv"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/weekplan"
)

// WeekPlans writes and reads a person's ideas for the week.
type WeekPlans interface {
	Current(ctx context.Context, userID string) (weekplan.Plan, bool, error)
	Make(ctx context.Context, userID, industry string) (weekplan.Plan, bool, error)
}

func (a *App) getWeekPlan(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	plan, _, err := a.deps.WeekPlans.Current(r.Context(), identity.UserID)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeData(w, http.StatusOK, plan)
}

// makeWeekPlan writes this week's ideas. Asking again in the same week returns
// them without another model call, and that costs nothing.
func (a *App) makeWeekPlan(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	if allowed, wait := a.autofills.allow(identity.UserID); !allowed {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "too_many_requests", "you have asked for this many times this hour; try again later")
		return
	}
	profile, _ := r.Context().Value(activeProfileKey{}).(accounts.Profile)
	charge, ok := a.reserveFor(w, r, identity.UserID, a.deps.WeekPlanBiller)
	if !ok {
		return
	}
	plan, made, err := a.deps.WeekPlans.Make(r.Context(), identity.UserID, profile.Industry)
	a.settleFor(r, identity.UserID, a.deps.WeekPlanBiller, charge, made && err == nil)
	switch {
	case errors.Is(err, weekplan.ErrLocked):
		writeError(w, http.StatusConflict, "week_plan_locked", "make a few videos first and we will plan your week for you")
	case errors.Is(err, weekplan.ErrUnavailable):
		writeUnavailable(w, r, err, "we could not plan your week right now; you were not charged")
	case err != nil:
		writeInternal(w, r, err)
	default:
		writeData(w, http.StatusOK, plan)
	}
}
