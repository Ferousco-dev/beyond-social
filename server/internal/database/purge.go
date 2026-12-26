package database

import (
	"context"
	"fmt"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/purge"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PurgeStore implements purge.Store.
type PurgeStore struct{ pool *pgxpool.Pool }

func NewPurgeStore(pool *pgxpool.Pool) *PurgeStore { return &PurgeStore{pool: pool} }

// ErasedTables are the tables whose rows for a person are deleted, in an order
// that respects their references. KeptTables hold financial or legal records and
// are left alone. Every table with a user_id must be in one list; a test enforces it.
var (
	ErasedTables = []string{
		"post_metrics", "scheduled_posts", "long_videos", "editor_projects", "messages", "conversation_summaries", "conversations", "user_memories", "workflow_steps", "workflows",
		"discovery_videos", "discoveries", "jobs", "avatar_handoffs", "avatars", "social_oauth_states", "asset_groups", "library_assets", "library_groups", "voice_links", "cloned_voices",
		"social_connections", "media", "usage_events", "usage_state", "ai_usage", "provider_spend", "week_plans", "cast_sheets", "series_episodes", "series",
	}
	// signup_grants holds no address, only a hash: it is what stops welcome credits being
	// handed out again when someone deletes their account and signs up with the same email.
	KeptTables = []string{"admin_audit_log", "credit_balances", "credit_ledger", "invoices", "payments", "plan_payments", "subscriptions", "subscription_events", "signup_grants"}
)

func (s *PurgeStore) Pending(ctx context.Context, limit int) ([]string, error) {
	rows, err := s.pool.Query(ctx, `select id::text from public.profiles where deleted_at is not null and purged_at is null order by deleted_at limit $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func (s *PurgeStore) column(ctx context.Context, query, userID string) ([]string, error) {
	rows, err := s.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

func (s *PurgeStore) Paths(ctx context.Context, userID string) (purge.Paths, error) {
	media, err := s.column(ctx, `select path from public.media where user_id = $1`, userID)
	if err != nil {
		return purge.Paths{}, err
	}
	footage, err := s.column(ctx, `select storage_path from public.avatars where user_id = $1 and storage_path is not null and footage_deleted_at is null`, userID)
	return purge.Paths{Media: media, Footage: footage}, err
}

func (s *PurgeStore) Erase(ctx context.Context, userID string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // rollback after commit is a no-op
	for _, table := range ErasedTables {
		// The names come from the list above, never from input.
		if _, err := tx.Exec(ctx, fmt.Sprintf(`delete from public.%s where user_id = $1`, table), userID); err != nil {
			return fmt.Errorf("erase %s: %w", table, err)
		}
	}
	// What is left of the profile is a stub the kept records point to.
	if _, err := tx.Exec(ctx, `
		update public.profiles
		set email = 'deleted-' || id::text || '@deleted.invalid', display_name = '', phone = '', business_name = '', purged_at = now()
		where id = $1 and deleted_at is not null`, userID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// RetainedLogs are the operational logs kept only for LogRetention, whatever
// the account. The names come from this list, never from input.
var RetainedLogs = []string{"ai_usage", "usage_events", "provider_spend"}

// PruneLogs deletes operational log rows created before the cut-off.
func (s *PurgeStore) PruneLogs(ctx context.Context, before time.Time) (int64, error) {
	var total int64
	for _, table := range RetainedLogs {
		result, err := s.pool.Exec(ctx, fmt.Sprintf(`delete from public.%s where created_at < $1`, table), before)
		if err != nil {
			return total, fmt.Errorf("prune %s: %w", table, err)
		}
		total += result.RowsAffected()
	}
	return total, nil
}

// fetchJobType is the job that copies a linked video for watching and trimming.
// It matches analysis.FetchJobType; a test keeps the two equal.
const fetchJobType = "video_fetch"

// ExpiredCopies lists stored copies of linked videos made before the cut-off,
// leaving out those saved as the reference of an asset.
func (s *PurgeStore) ExpiredCopies(ctx context.Context, before time.Time, limit int) ([]purge.Copy, error) {
	rows, err := s.pool.Query(ctx, `
		select m.id::text, m.path from public.media m
		join public.jobs j on j.id = m.source_job_id
		where j.job_type = $1 and m.created_at < $2
		and not exists (select 1 from public.library_groups g where g.reference_media_id = m.id)
		order by m.created_at limit $3`, fetchJobType, before, limit)
	if err != nil {
		return nil, fmt.Errorf("list expired copies: %w", err)
	}
	defer rows.Close()
	var out []purge.Copy
	for rows.Next() {
		var c purge.Copy
		if err := rows.Scan(&c.ID, &c.Path); err != nil {
			return nil, fmt.Errorf("scan expired copy: %w", err)
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// RemoveCopy forgets one stored copy whose file has been deleted.
func (s *PurgeStore) RemoveCopy(ctx context.Context, id string) error {
	if _, err := s.pool.Exec(ctx, `delete from public.media where id = $1`, id); err != nil {
		return fmt.Errorf("remove copy: %w", err)
	}
	return nil
}
