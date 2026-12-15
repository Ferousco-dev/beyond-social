-- A long video made on the server, part by part, so the person can close the page.
-- The parts live in one JSON list: at most 24, always read and written together.
create table public.long_videos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  project_id      uuid not null references public.editor_projects (id) on delete cascade,
  idempotency_key text,
  state           text not null default 'running' check (state in ('running', 'paused', 'completed', 'failed')),
  aspect_ratio    text not null check (aspect_ratio in ('9:16', '16:9', '1:1')),
  sound           boolean not null default false,
  look            text not null default '' check (char_length(look) <= 300),
  voice           text not null default '' check (char_length(voice) <= 100),
  image_media_id  uuid,
  notify_email    boolean not null default true,
  message         text not null default '' check (char_length(message) <= 300),
  parts           jsonb not null check (jsonb_typeof(parts) = 'array' and jsonb_array_length(parts) between 1 and 24),
  next_run_at     timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  completed_at    timestamptz
);
create unique index long_videos_idempotency_idx on public.long_videos (user_id, idempotency_key) where idempotency_key is not null;
create index long_videos_due_idx on public.long_videos (next_run_at) where state in ('running', 'paused');
create index long_videos_project_idx on public.long_videos (project_id, created_at desc);
create index long_videos_user_idx on public.long_videos (user_id, created_at desc);
alter table public.long_videos enable row level security;
