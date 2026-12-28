package database

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/onboarding"
)

// OnboardingStore implements onboarding.Store.
type OnboardingStore struct{ pool *pgxpool.Pool }

func NewOnboardingStore(pool *pgxpool.Pool) *OnboardingStore { return &OnboardingStore{pool: pool} }

// setupHome is the person's home: the one set up here, or for someone who
// already had photos filed, the group holding the most of them.
const setupHome = `
	select g.id, g.name, g.about, count(m.id) as photos
	from public.library_groups g
	left join public.library_assets a on a.group_id = g.id and a.user_id = g.user_id and a.kind = 'environment'
	left join public.media m on m.id = a.media_id and m.kind = 'image'
	where g.user_id = $1 and g.kind <> 'person'
	group by g.id
	having g.kind = 'place' or count(m.id) > 0
	order by (g.kind = 'place') desc, count(m.id) desc, g.created_at
	limit 1`

const setupPerson = `
	select g.id from public.library_groups g
	where g.user_id = $1 and g.kind = 'person'`

const setupFace = `
	exists (
		select 1 from public.library_assets a join public.media m on m.id = a.media_id and m.kind = 'image'
		where a.user_id = $1 and a.kind = 'face' and a.consent_at is not null
	)`

const setupVoice = `
	exists (
		select 1 from public.library_assets a join public.media m on m.id = a.media_id and m.kind = 'audio'
		where a.user_id = $1 and a.kind = 'voice' and a.consent_at is not null
	)`

func (s *OnboardingStore) Load(ctx context.Context, userID string) (onboarding.Record, error) {
	var r onboarding.Record
	err := s.pool.QueryRow(ctx, `
		with home as (`+setupHome+`), person as (`+setupPerson+`)
		select p.display_name, p.phone, p.setup_done_at is not null,
			coalesce(person.id::text, ''), coalesce(home.id::text, ''), coalesce(home.name, ''), coalesce(home.about, ''),
			p.display_name <> '', p.phone <> '', `+setupFace+`, `+setupVoice+`, coalesce(home.photos, 0) >= $2, coalesce(home.about, '') <> ''
		from public.profiles p left join home on true left join person on true
		where p.id = $1`, userID, onboarding.MinPhotos).
		Scan(&r.Name, &r.Phone, &r.Done, &r.PersonGroup, &r.HomeGroup, &r.HomeName, &r.About,
			&r.NameOK, &r.PhoneOK, &r.FaceOK, &r.VoiceOK, &r.HomeOK, &r.AboutOK)
	return r, err
}

func (s *OnboardingStore) SavePerson(ctx context.Context, userID, name, phone string) (string, error) {
	var id string
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `update public.profiles set display_name = $2, phone = $3 where id = $1`, userID, name, phone); err != nil {
			return err
		}
		err := tx.QueryRow(ctx, `update public.library_groups set name = $2, updated_at = now() where user_id = $1 and kind = 'person' returning id::text`, userID, name).Scan(&id)
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		// A person someone already filed under this name becomes the one set up here.
		return tx.QueryRow(ctx, `
			insert into public.library_groups as g (user_id, name, kind) values ($1, $2, 'person')
			on conflict (user_id, lower(name)) do update set kind = 'person', updated_at = now() where g.kind <> 'place'
			returning id::text`, userID, name).Scan(&id)
	})
	return id, setupErr(err)
}

func (s *OnboardingStore) SaveIndustry(ctx context.Context, userID, industry string) error {
	_, err := s.pool.Exec(ctx, `update public.profiles set industry = $2 where id = $1`, userID, industry)
	return err
}

func (s *OnboardingStore) SaveHome(ctx context.Context, userID, name, about string) (string, error) {
	var id string
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		// Two saves at once must not make two homes.
		if _, err := tx.Exec(ctx, `select 1 from public.profiles where id = $1 for update`, userID); err != nil {
			return err
		}
		err := tx.QueryRow(ctx, `
			with home as (`+setupHome+`)
			update public.library_groups g set name = $2, about = $3, kind = 'place', updated_at = now()
			from home where g.id = home.id returning g.id::text`, userID, name, about).Scan(&id)
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		return tx.QueryRow(ctx, `
			insert into public.library_groups as g (user_id, name, about, kind) values ($1, $2, $3, 'place')
			on conflict (user_id, lower(name)) do update set about = excluded.about, kind = 'place', updated_at = now() where g.kind <> 'person'
			returning id::text`, userID, name, about).Scan(&id)
	})
	return id, setupErr(err)
}

func (s *OnboardingStore) Finish(ctx context.Context, userID string) (bool, error) {
	tag, err := s.pool.Exec(ctx, `
		update public.profiles set setup_done_at = coalesce(setup_done_at, now())
		where id = $1 and display_name <> '' and phone <> ''`, userID)
	return tag.RowsAffected() == 1, err
}

// setupErr reads "no row came back" as a name the other group already has.
func setupErr(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return assetlib.ErrGroupNameTaken
	}
	return groupErr(err)
}
