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
	Make(ctx context.Context, userID, industry, country string) (weekplan.Plan, bool, error)
	Prepare(ctx context.Context, userID, industry, country string) bool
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

type weekRequest struct {
	// Country is where the person is, so the examples are from there.
	Country string `json:"country"`
}

// prepareWeekPlan starts looking for the best videos in the person's industry
// and says whether they are in, so the browser waits and not this request.
func (a *App) prepareWeekPlan(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req weekRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	profile, _ := r.Context().Value(activeProfileKey{}).(accounts.Profile)
	writeData(w, http.StatusOK, map[string]bool{"ready": a.deps.WeekPlans.Prepare(r.Context(), identity.UserID, profile.Industry, req.Country)})
}

// makeWeekPlan writes this week's ideas. Asking again in the same week returns
// them without another model call, and that costs nothing.
func (a *App) makeWeekPlan(w http.ResponseWriter, r *http.Request) {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		writeUnauthorized(w)
		return
	}
	var req weekRequest
	if !decodeJSON(w, r, &req) {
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
	plan, made, err := a.deps.WeekPlans.Make(r.Context(), identity.UserID, profile.Industry, req.Country)
	a.settleFor(r, identity.UserID, a.deps.WeekPlanBiller, charge, made && err == nil)
	switch {
	case errors.Is(err, weekplan.ErrStillLooking):
		writeError(w, http.StatusConflict, "still_looking", "we are still finding top videos for you; try again in a minute, you were not charged")
	case errors.Is(err, weekplan.ErrUnavailable):
		writeUnavailable(w, r, err, "we could not plan your week right now; you were not charged")
	case err != nil:
		writeInternal(w, r, err)
	default:
		writeData(w, http.StatusOK, plan)
	}
}
