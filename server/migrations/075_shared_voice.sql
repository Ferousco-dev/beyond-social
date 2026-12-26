-- Every asset speaks in the voice saved at setup. Turned off for one asset
-- when the person takes that voice off it.
alter table public.library_groups add column shared_voice boolean not null default true;
