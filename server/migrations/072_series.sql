-- A series: videos made as episodes that share one cast and carry on one
-- story. The look is the cast's look, word for word, so every episode shows
-- the same person; each episode keeps a short note of what happened, which the
-- next episode's script is written from.
create table public.series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  look text not null check (char_length(look) between 1 and 300),
  aspect_ratio text not null check (aspect_ratio in ('9:16', '16:9', '1:1')),
  created_at timestamptz not null default now()
);
create index series_user_idx on public.series (user_id, created_at desc);

-- key names the video the episode was recorded for, so recording it twice
-- (a double press, a retry) makes one episode.
create table public.series_episodes (
  series_id uuid not null references public.series (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  number integer not null check (number > 0),
  key uuid not null,
  summary text not null check (char_length(summary) between 1 and 400),
  created_at timestamptz not null default now(),
  primary key (series_id, number),
  unique (series_id, key)
);

alter table public.series enable row level security;
alter table public.series_episodes enable row level security;
