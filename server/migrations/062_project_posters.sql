-- A small still of each project's video, taken in the editor, so Projects shows a real picture.
alter table public.editor_projects add column if not exists poster bytea check (octet_length(poster) <= 65536);
