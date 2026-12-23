-- The saved cast: the pictures drawn for a look (who is on camera and where),
-- so every part of a video, and a video made after a restart or on another
-- server, shows the same person. Before this the pictures were held in memory
-- and a restart drew a new face. 070 is taken by the Creator plan change.
--
-- scene_url and portrait_url are the links KIE reads, good until links_until.
-- The media ids are the person's own copies, which outlast KIE's links, so a
-- cast member can be used months later without being drawn again.
create table public.cast_sheets (
  id uuid not null default gen_random_uuid() unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  look_key text not null check (char_length(look_key) = 64),
  name text not null default '' check (char_length(name) <= 40),
  look text not null,
  aspect_ratio text not null,
  scene_url text not null check (scene_url like 'https://%'),
  portrait_url text not null default '' check (portrait_url = '' or portrait_url like 'https://%'),
  scene_media_id uuid references public.media (id) on delete set null,
  portrait_media_id uuid references public.media (id) on delete set null,
  drawn_at timestamptz not null default now(),
  links_until timestamptz not null,
  primary key (user_id, look_key)
);
create index cast_sheets_user_idx on public.cast_sheets (user_id, drawn_at desc);

alter table public.cast_sheets enable row level security;
