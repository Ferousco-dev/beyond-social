-- Setup before the first video. A person proves their email, adds their face
-- and adds a home with photos; generation needs all three, so each is recorded.
alter table public.profiles
  add column email_verified_at timestamptz,
  add column setup_done_at timestamptz;

-- Accounts that already exist keep working without a new code.
update public.profiles set email_verified_at = now();

-- What a group is (a person, a place), and what to say about it in a video.
alter table public.library_groups
  add column kind text not null default '' check (kind in ('', 'person', 'place')),
  add column about text not null default '' check (char_length(about) <= 500);
create unique index library_groups_setup_idx on public.library_groups (user_id, kind) where kind = 'person';
