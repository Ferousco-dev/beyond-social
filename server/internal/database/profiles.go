package database

import (
	"context"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ProfileStore implements accounts.Store.
type ProfileStore struct {
	pool        *pgxpool.Pool
	adminEmails map[string]bool
}

func NewProfileStore(pool *pgxpool.Pool) *ProfileStore { return &ProfileStore{pool: pool} }

// WithAdminEmails makes these addresses admins on their next sign-in.
func (s *ProfileStore) WithAdminEmails(emails []string) *ProfileStore {
	s.adminEmails = make(map[string]bool, len(emails))
	for _, e := range emails {
		s.adminEmails[strings.ToLower(strings.TrimSpace(e))] = true
	}
	return s
}

func (s *ProfileStore) Ensure(ctx context.Context, id, email, displayName string) (accounts.Profile, error) {
	// The no-op update makes RETURNING work on conflict without changing anything.
	return s.one(ctx, `
		insert into public.profiles (id, email, display_name)
		values ($1, $2, $3)
		on conflict (id) do update set id = excluded.id
		returning `+profileColumns, id, email, displayName)
}

const profileColumns = `id::text, email, display_name, role, coalesce(industry, ''), created_at, suspended_at, deleted_at, signup_granted_at, email_verified_at, setup_done_at`

// one runs a query that returns a single profile, and makes its owner an admin
// when the address is on the admin list. The address must be proven first:
// anyone can type an admin's email into the sign-up form.
func (s *ProfileStore) one(ctx context.Context, query string, args ...any) (accounts.Profile, error) {
	var p accounts.Profile
	var role string
	err := s.pool.QueryRow(ctx, query, args...).Scan(&p.ID, &p.Email, &p.DisplayName, &role, &p.Industry, &p.CreatedAt, &p.SuspendedAt, &p.DeletedAt, &p.GrantedAt, &p.EmailVerifiedAt, &p.SetupDoneAt)
	if err != nil {
		return p, err
	}
	p.Role = accounts.Role(role)
	if p.Role != accounts.RoleAdmin && p.EmailVerifiedAt != nil && s.adminEmails[strings.ToLower(p.Email)] {
		if _, err := s.pool.Exec(ctx, `update public.profiles set role = 'admin' where id = $1`, p.ID); err != nil {
			return p, err
		}
		p.Role = accounts.RoleAdmin
	}
	return p, nil
}

func (s *ProfileStore) MarkEmailVerified(ctx context.Context, id string) (accounts.Profile, error) {
	return s.one(ctx, `update public.profiles set email_verified_at = coalesce(email_verified_at, now()) where id = $1 returning `+profileColumns, id)
}

func (s *ProfileStore) MarkGranted(ctx context.Context, id string) error {
	_, err := s.pool.Exec(ctx, `update public.profiles set signup_granted_at = now() where id = $1 and signup_granted_at is null`, id)
	return err
}

func (s *ProfileStore) SetDisplayName(ctx context.Context, id, name string) (accounts.Profile, error) {
	return s.one(ctx, `update public.profiles set display_name = $2 where id = $1 returning `+profileColumns, id, name)
}

func (s *ProfileStore) MarkDeleted(ctx context.Context, id string) error {
	_, err := s.pool.Exec(ctx, `update public.profiles set deleted_at = coalesce(deleted_at, now()) where id = $1`, id)
	return err
}

func (s *ProfileStore) SetSuspended(ctx context.Context, id string, suspended bool) (bool, error) {
	tag, err := s.pool.Exec(ctx, `
		update public.profiles
		set suspended_at = case when $2 then coalesce(suspended_at, now()) else null end
		where id = $1 and deleted_at is null`, id, suspended)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

// SetRegistrationDetails keeps what sign-up recorded. A phone, business name or
// industry the person has since changed wins over the copy in their token.
func (s *ProfileStore) SetRegistrationDetails(ctx context.Context, id string, details accounts.RegistrationDetails) error {
	_, err := s.pool.Exec(ctx, `
		update public.profiles set
			phone = case when phone = '' then $2 else phone end,
			business_name = case when business_name = '' then $3 else business_name end,
			industry = case when industry = '' then $4 else industry end
		where id = $1`, id, details.Phone, details.BusinessName, details.Industry)
	return err
}

// Email returns where to write to a person, for the product's own emails.
func (s *ProfileStore) Email(ctx context.Context, id string) (string, error) {
	var email string
	err := s.pool.QueryRow(ctx, `select email from public.profiles where id = $1 and deleted_at is null`, id).Scan(&email)
	return email, err
}

// IsAdmin reports whether the account is an admin, so a failure can be worded
// for the person who can fix it.
func (s *ProfileStore) IsAdmin(ctx context.Context, id string) (bool, error) {
	var admin bool
	err := s.pool.QueryRow(ctx, `select role = 'admin' from public.profiles where id = $1`, id).Scan(&admin)
	return admin, err
}
