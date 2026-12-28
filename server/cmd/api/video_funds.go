package main

import (
	"context"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/database"
	"github.com/Ferousco-dev/beyond-social/server/internal/funds"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
	"github.com/Ferousco-dev/beyond-social/server/internal/providers"
	"github.com/Ferousco-dev/beyond-social/server/internal/secrets"
	"github.com/jackc/pgx/v5/pgxpool"
)

// kieCreditUSD is what one kie.ai credit costs.
const kieCreditUSD = 0.005

type unitCosts interface {
	UnitCost(ctx context.Context, action string) (provider string, usd float64, ok bool, err error)
}

func newVideoFunds(pool *pgxpool.Pool, checker *providers.Checker, key provider.KeyFunc, clips *generate.Service, costs unitCosts, reporter alerts.Reporter) *funds.Guard {
	store := database.NewFundsStore(pool)
	return &funds.Guard{
		Left: func(ctx context.Context) (float64, error) {
			value, err := key(ctx)
			if err != nil {
				return 0, err
			}
			balance, err := checker.Balance(ctx, secrets.NameKIE, value)
			return balance.Amount, err
		},
		Price: func(ctx context.Context, need funds.Need) (float64, error) {
			return videoPrice(ctx, costs, clips.Priced(ctx, generate.MaxClipSeconds), need)
		},
		Waiting: store.Waiting,
		Started: store.Started,
		Short: func(ctx context.Context, err *funds.ShortError) {
			alerts.Report(ctx, reporter, &provider.Error{Provider: secrets.NameKIE, Status: http.StatusPaymentRequired, Message: err.Error()}, alerts.Context{Source: "video start"})
		},
	}
}

// videoPrice is a need in kie.ai credits, at the dearest model its clips may be made with.
func videoPrice(ctx context.Context, costs unitCosts, engines []string, need funds.Need) (float64, error) {
	clip := 0.0
	if need.ClipSeconds > 0 {
		for _, engine := range engines {
			_, usd, _, err := costs.UnitCost(ctx, credits.VideoAction(need.Sound, engine))
			if err != nil {
				return 0, err
			}
			clip = max(clip, usd)
		}
	}
	talk := 0.0
	if need.TalkSeconds > 0 {
		_, usd, _, err := costs.UnitCost(ctx, credits.ActionTalkingSecond)
		if err != nil {
			return 0, err
		}
		talk = usd
	}
	return (clip*float64(need.ClipSeconds) + talk*float64(need.TalkSeconds)) / kieCreditUSD, nil
}
