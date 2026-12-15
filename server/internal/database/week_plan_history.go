package database

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Ferousco-dev/beyond-social/server/internal/weekplan"
)

// madeLimit and postedLimit keep the brief short: enough to learn a person's
// subjects and what their audience liked, not their whole history.
const (
	madeLimit   = 8
	postedLimit = 5
)

// WeekPlanHistory implements weekplan.History over finished video jobs and
// published posts with their latest view counts.
type WeekPlanHistory struct{ pool *pgxpool.Pool }

func NewWeekPlanHistory(pool *pgxpool.Pool) *WeekPlanHistory { return &WeekPlanHistory{pool: pool} }

func (s *WeekPlanHistory) Recent(ctx context.Context, userID string) ([]string, []weekplan.Posted, error) {
	made, err := s.made(ctx, userID)
	if err != nil {
		return nil, nil, err
	}
	posted, err := s.posted(ctx, userID)
	if err != nil {
		return nil, nil, err
	}
	return made, posted, nil
}

/*
made reads the words behind the person's latest finished videos. A new video
keeps them in its first scene; edits and avatar videos keep them as prompt.
The same words twice count once.
*/
func (s *WeekPlanHistory) made(ctx context.Context, userID string) ([]string, error) {
	rows, err := s.pool.Query(ctx, `
		select coalesce(nullif(j.input->>'prompt', ''), j.input->'scenes'->0->>'prompt', '')
		from public.jobs j
		where `+libraryFinished+`
		order by coalesce(j.completed_at, j.created_at) desc
		limit $2`, userID, madeLimit*2)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	seen := map[string]bool{}
	made := []string{}
	for rows.Next() {
		var prompt string
		if err := rows.Scan(&prompt); err != nil {
			return nil, err
		}
		prompt = strings.Join(strings.Fields(prompt), " ")
		key := strings.ToLower(prompt)
		if prompt == "" || seen[key] {
			continue
		}
		seen[key] = true
		made = append(made, prompt)
		if len(made) == madeLimit {
			break
		}
	}
	return made, rows.Err()
}

// posted reads the person's published posts that have been counted, most
// viewed first.
func (s *WeekPlanHistory) posted(ctx context.Context, userID string) ([]weekplan.Posted, error) {
	rows, err := s.pool.Query(ctx, `
		select coalesce(nullif(p.title, ''), left(p.caption, 100)), p.platform, m.views, m.likes
		from public.scheduled_posts p
		join lateral (
			select pm.views, pm.likes from public.post_metrics pm
			where pm.post_id = p.id order by pm.collected_at desc limit 1
		) m on true
		where p.user_id = $1 and p.status = 'published'
		order by m.views desc, m.likes desc
		limit $2`, userID, postedLimit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	posted := []weekplan.Posted{}
	for rows.Next() {
		var p weekplan.Posted
		if err := rows.Scan(&p.Title, &p.Platform, &p.Views, &p.Likes); err != nil {
			return nil, err
		}
		posted = append(posted, p)
	}
	return posted, rows.Err()
}
