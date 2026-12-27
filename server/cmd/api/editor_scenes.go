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
	builder  generate.Builder
}

func (e editorScenes) Preview(ctx context.Context, userID string, r generate.Request) (generate.Preview, error) {
	return e.generate.Preview(ctx, e.builder, userID, r)
}

func (e editorScenes) Submit(ctx context.Context, userID string, r generate.Request, key string) (jobs.Job, bool, error) {
	return e.generate.Submit(ctx, userID, r, key)
}

func (e editorScenes) Quote(ctx context.Context, seconds int, sound bool) (int, error) {
	return quoteMost(ctx, e.credits, e.generate.Priced(ctx, seconds), seconds, sound)
}

// quoteMost is the price of the dearest model a clip may be made with, so a
// person never pays more than they were shown when Gemini picks the model.
func quoteMost(ctx context.Context, q interface {
	Quote(context.Context, string) (int, error)
}, engines []string, seconds int, sound bool) (int, error) {
	most := 0
	for _, engine := range engines {
		rate, err := q.Quote(ctx, credits.VideoAction(sound, engine))
		if err != nil {
			return 0, err
		}
		most = max(most, rate*seconds)
	}
	return most, nil
}
