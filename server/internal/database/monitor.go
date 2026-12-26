package database

import (
	"context"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/monitor"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// MonitorStore implements monitor.Store. It only reads.
type MonitorStore struct{ pool *pgxpool.Pool }

func NewMonitorStore(pool *pgxpool.Pool) *MonitorStore { return &MonitorStore{pool: pool} }

func (s *MonitorStore) Failures(ctx context.Context, since time.Time, limit int) ([]monitor.Failure, error) {
	rows, err := s.pool.Query(ctx, `
		select id, what, state, regexp_replace(reason, '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', '(id hidden)', 'gi'), count, at from (
			select id::text, job_type as what, 'failed' as state, coalesce(nullif(error, ''), 'no reason given') as reason, 1 as count, coalesce(completed_at, updated_at) as at
			from public.jobs where status = 'failed' and updated_at >= $1
			union all
			select id::text, job_type, 'stuck', 'still ' || status || ' after ' || (extract(epoch from now() - created_at)::int / 60) || ' minutes', 1, created_at
			from public.jobs where status in ('queued', 'running') and created_at < $2
			union all
			select id::text, 'whole_video', state, coalesce(nullif(message, ''), 'no reason given'), 1, updated_at
			from public.long_videos where state in ('failed', 'paused') and updated_at >= $1
			union all
			select id::text, 'post_to_' || platform, 'failed', coalesce(nullif(error, ''), 'no reason given'), 1, updated_at
			from public.scheduled_posts where status = 'failed' and updated_at >= $1
			union all
			-- A page report is written by a browser, so its words are never passed on to an assistant.
			select id::text, case kind when 'page_error' then kind else kind || ' ' || provider end, 'open',
				case kind when 'page_error' then 'a page crashed for someone, see the admin Alerts page' else message end, count, last_seen
			from public.admin_alerts where resolved_at is null and last_seen >= $1
		) found order by at desc limit $3`, since, time.Now().Add(-monitor.StuckAfter), limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (f monitor.Failure, err error) {
		err = row.Scan(&f.ID, &f.What, &f.State, &f.Reason, &f.Count, &f.At)
		return f, err
	})
}

func (s *MonitorStore) InProgress(ctx context.Context, limit int) ([]monitor.Making, error) {
	rows, err := s.pool.Query(ctx, `
		select id, what, state, done, parts, at from (
			select id::text, 'whole_video' as what, state,
				(select count(*) from jsonb_array_elements(v.parts) p where p->>'state' = 'completed')::int as done,
				jsonb_array_length(v.parts) as parts, created_at as at
			from public.long_videos v where state in ('running', 'paused')
			union all
			select id::text, job_type, status, 0, 1, created_at
			from public.jobs where status in ('queued', 'running')
		) found order by at limit $1`, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (m monitor.Making, err error) {
		err = row.Scan(&m.ID, &m.What, &m.State, &m.PartsDone, &m.Parts, &m.StartedAt)
		return m, err
	})
}
