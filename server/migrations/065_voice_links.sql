-- Phone recording links: a QR code on the computer opens a page on the phone
-- that records a voice into the owner's library. Each link belongs to one
-- person, lasts ten minutes and works once. Only a SHA-256 of its secret is
-- kept, so a copy of this table cannot be used to record into anyone's account.
create table public.voice_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  secret_hash bytea not null unique check (octet_length(secret_hash) = 32),
  label text not null check (char_length(label) between 1 and 60),
  expires_at timestamptz not null,
  used_at timestamptz,
  asset_id uuid,
  created_at timestamptz not null default now()
);

create index voice_links_user_idx on public.voice_links (user_id, created_at desc);

-- No policies: only the API, which checks the secret and the owner, reads it.
alter table public.voice_links enable row level security;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'auth') then
    execute
      'alter table public.voice_links add constraint voice_links_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade';
  end if;
end
$$;
