package main

import (
	"context"

	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

// editorScenes joins the clip generator and the price list for the editor.
type editorScenes struct {
	generate *generate.Service
	credits  *credits.Service
}

func (e editorScenes) Submit(ctx context.Context, userID string, r generate.Request, key string) (jobs.Job, bool, error) {
	return e.generate.Submit(ctx, userID, r, key)
}

func (e editorScenes) Quote(ctx context.Context, seconds int, sound, reference bool) (int, error) {
	return quoteMost(ctx, e.credits, e.generate.Candidates(ctx), seconds, sound, reference)
}

// quoteMost is the price of the dearest model a clip may be made with, so a
// person never pays more than they were shown when Gemini picks the model. A
// model shown a reference video bills its seconds twice.
func quoteMost(ctx context.Context, q interface {
	Quote(context.Context, string) (int, error)
}, engines []string, seconds int, sound, reference bool) (int, error) {
	most := 0
	for _, engine := range engines {
		rate, err := q.Quote(ctx, credits.VideoAction(sound, engine))
		if err != nil {
			return 0, err
		}
		billed := seconds
		if reference && generate.IsSeedance(engine) {
			billed *= 2
		}
		most = max(most, rate*billed)
	}
	return most, nil
}
