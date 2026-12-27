package database

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
)

// Claim leases due jobs. SKIP LOCKED lets several instances claim without
// blocking each other, and the lease (a pushed-out next_run_at) means a job
// whose worker died simply becomes due again.
func (s *JobStore) Claim(ctx context.Context, jobType string, limit int, lease time.Duration) ([]jobs.Job, error) {
	rows, err := s.pool.Query(ctx, `
		with due as (
			select id as due_id from public.jobs
			where job_type = $1 and status in ('queued', 'running') and next_run_at <= now()
			order by next_run_at
			limit $2
			for update skip locked
		)
		update public.jobs
		set next_run_at = now() + make_interval(secs => $3)
		from due
		where id = due.due_id
		returning `+jobColumns, jobType, limit, lease.Seconds())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var claimed []jobs.Job
	for rows.Next() {
		job, err := scanJob(rows)
		if err != nil {
			return nil, err
		}
		claimed = append(claimed, job)
	}
	return claimed, rows.Err()
}

// Advance locks the row, checks the lifecycle rules against the status it
// actually holds, and applies the update in one short transaction. Terminal
// jobs reject further changes, which is what makes late or repeated provider
// callbacks harmless.
func (s *JobStore) Advance(ctx context.Context, jobID string, u jobs.Update) (jobs.Job, error) {
	var result []byte
	if u.Result != nil {
		encoded, err := json.Marshal(u.Result)
		if err != nil {
			return jobs.Job{}, fmt.Errorf("%w: result is not valid JSON", jobs.ErrInvalidInput)
		}
		result = encoded
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return jobs.Job{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var current string
	if err := tx.QueryRow(ctx, `select status from public.jobs where id = $1 for update`, jobID).Scan(&current); err != nil {
		return jobs.Job{}, mapError(err)
	}
	if jobs.Status(current).Terminal() {
		return jobs.Job{}, fmt.Errorf("%w: job is already %s", jobs.ErrInvalidTransition, current)
	}
	if u.Status != "" && u.Status != jobs.Status(current) {
		if err := jobs.ValidateTransition(jobs.Status(current), u.Status); err != nil {
			return jobs.Job{}, err
		}
	}

	updated, err := scanJob(tx.QueryRow(ctx, `
		update public.jobs
		set status = coalesce(nullif($2, ''), status),
		    stage = coalesce($3, stage),
		    progress = coalesce($4, progress),
		    provider_task_id = coalesce($5, provider_task_id),
		    result = coalesce($6::jsonb, result),
		    error = case when $7 <> '' then $7 else error end,
		    retry_count = retry_count + $8,
		    next_run_at = case when coalesce(nullif($2, ''), status) in ('completed', 'failed', 'ready')
		                       then null else coalesce($9, next_run_at) end,
		    started_at = case when coalesce(nullif($2, ''), status) = 'running' and started_at is null
		                      then now() else started_at end,
		    completed_at = case when coalesce(nullif($2, ''), status) in ('completed', 'failed', 'ready')
		                        then now() else completed_at end,
		    updated_at = now()
		where id = $1
		returning `+jobColumns,
		jobID, string(u.Status), u.Stage, u.Progress, u.ProviderTaskID, result, u.Error, u.RetryDelta, u.NextRun))
	if err != nil {
		return jobs.Job{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return jobs.Job{}, err
	}
	return updated, nil
}

// voiceSwapLife is how long a swap may say it is still cloning. One that began
// longer ago was lost, to a restart say, and its clip keeps the voice it has.
const voiceSwapLife = 10 * time.Minute

// VoiceStates reads how far the voice swap of each of a user's clips has got:
// "cloning" or "done". A clip that is not being swapped, whose swap failed or
// was lost, is left out.
func (s *JobStore) VoiceStates(ctx context.Context, userID string, jobIDs []string) (map[string]string, error) {
	rows, err := s.pool.Query(ctx, `
		select id::text, result->>'voice', coalesce(result->>'voice_at', '')
		from public.jobs
		where user_id = $1 and id = any($2::uuid[]) and result->>'voice' in ('cloning', 'done')`, userID, jobIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var id, state, at string
		if err := rows.Scan(&id, &state, &at); err != nil {
			return nil, err
		}
		if state := LiveVoiceState(state, at, time.Now()); state != "" {
			out[id] = state
		}
	}
	return out, rows.Err()
}

// LiveVoiceState is the state to show for a swap that began at: a swap still
// cloning after voiceSwapLife was lost and shows nothing.
func LiveVoiceState(state, at string, now time.Time) string {
	if state != "cloning" {
		return state
	}
	began, err := time.Parse(time.RFC3339, at)
	if err != nil || now.Sub(began) > voiceSwapLife {
		return ""
	}
	return state
}

// SaveVoice keeps how far a delivered clip's voice swap has got.
func (s *JobStore) SaveVoice(ctx context.Context, jobID, state string) error {
	_, err := s.pool.Exec(ctx, `
		update public.jobs set result = coalesce(result, '{}'::jsonb) || jsonb_build_object('voice', $2::text)
		where id = $1 and status = 'completed'`, jobID, state)
	return err
}

// SaveFaults keeps what the check found wrong with a clip its owner already
// has. Nothing else about the finished job changes.
func (s *JobStore) SaveFaults(ctx context.Context, jobID string, problems []string) error {
	_, err := s.pool.Exec(ctx, `
		update public.jobs set result = coalesce(result, '{}'::jsonb) || jsonb_build_object('faults', $2::text[])
		where id = $1 and status = 'completed'`, jobID, problems)
	return err
}
