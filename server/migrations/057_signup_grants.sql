-- Welcome credits are given once per email address. Deleting an account removes
-- its ledger with it, so signing up again with the same address used to grant
-- them again, as often as wanted. This table remembers the address: a SHA-256 of
-- the inbox it delivers to, never the address itself.
--
-- user_id is the account that holds the grant. It deliberately has no foreign
-- key: the row must outlive the account. Only the API reads it, so row level
-- security is on with no policy.
create table public.signup_grants (
  email_key text primary key check (email_key ~ '^[0-9a-f]{64}$'),
  user_id uuid not null,
  created_at timestamptz not null default now()
);

alter table public.signup_grants enable row level security;
