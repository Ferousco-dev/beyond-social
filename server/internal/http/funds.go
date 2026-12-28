package httpserver

import (
	"errors"
	"fmt"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/funds"
	"github.com/Ferousco-dev/beyond-social/server/internal/longvideo"
)

// videoRest is what the video a first clip or voice opens still needs after
// it, so the whole video is checked before its first part is paid for.
type videoRest struct {
	RestClipSeconds int `json:"rest_clip_seconds"`
	RestTalkSeconds int `json:"rest_talk_seconds"`
}

func (v videoRest) need() funds.Need {
	within := func(seconds int) int { return min(max(seconds, 0), longvideo.MaxSeconds) }
	return funds.Need{ClipSeconds: within(v.RestClipSeconds), TalkSeconds: within(v.RestTalkSeconds)}
}

// canPayFor writes the reply and reports false when the video could not be finished.
func (a *App) canPayFor(w http.ResponseWriter, r *http.Request, userID string, need funds.Need) bool {
	if a.deps.Funds == nil {
		return true
	}
	var keys []string
	if key := r.Header.Get("Idempotency-Key"); key != "" {
		keys = []string{key}
	}
	return !a.writeFundsError(w, r, a.deps.Funds.Check(r.Context(), funds.Request{UserID: userID, Need: need, Keys: keys}))
}

// writeFundsError answers a video refused for the account behind it. Only an
// admin is told which account and how much; anyone else hears that it is us, not them.
func (a *App) writeFundsError(w http.ResponseWriter, r *http.Request, err error) bool {
	if !errors.Is(err, funds.ErrShort) {
		return false
	}
	message := "we cannot make new videos right now; nothing was started and you were not charged, so please try again later"
	var short *funds.ShortError
	if errors.As(err, &short) && a.isAdmin(r) {
		message = fmt.Sprintf("kie.ai has %.0f credits left and this video needs about %.0f; top it up, then try again. Nothing was started or charged", short.Left, short.Needed)
	}
	writeError(w, http.StatusServiceUnavailable, "videos_paused", message)
	return true
}

func (a *App) isAdmin(r *http.Request) bool {
	identity, ok := auth.IdentityFromContext(r.Context())
	if !ok {
		return false
	}
	profile, err := a.deps.Accounts.Active(r.Context(), identity.UserID, identity.Email, identity.Name)
	return err == nil && profile.Role == accounts.RoleAdmin
}
