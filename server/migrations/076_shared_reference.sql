-- A video whose camera and movement are followed, saved on an asset. The one on
-- the person group is shared by every asset, until an asset turns it off or has
-- its own. The key names the watch, so a video is watched and paid for once.
alter table public.library_groups
  add column reference_url text check (char_length(reference_url) <= 2000),
  add column reference_key text check (char_length(reference_key) between 8 and 128),
  add column reference_media_id uuid references public.media (id) on delete set null,
  add column shared_reference boolean not null default true,
  add constraint library_groups_reference_whole check ((reference_url is null) = (reference_key is null));
create index library_groups_reference_media_idx on public.library_groups (reference_media_id) where reference_media_id is not null;
