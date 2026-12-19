-- The credit ledger is the record of every credit in and out. It only ever gains
-- rows: a mistake is put right with a new correcting row, never by editing or
-- removing an old one. That holds for the server, an admin in the SQL editor,
-- and a bug alike.
create or replace function public.credit_ledger_append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'the credit ledger only takes new rows; add a correcting row instead'
    using errcode = 'restrict_violation';
end;
$$;

drop trigger if exists credit_ledger_append_only on public.credit_ledger;
create trigger credit_ledger_append_only
  before update or delete on public.credit_ledger
  for each row execute function public.credit_ledger_append_only();

-- Deleting a profile row used to delete its balance and ledger with it. Accounts
-- are closed by marking and purging the profile, which keeps both, so a hard
-- delete of a profile that has credit history is now refused.
alter table public.credit_ledger drop constraint if exists credit_ledger_user_id_fkey;
alter table public.credit_ledger
  add constraint credit_ledger_user_id_fkey foreign key (user_id) references public.profiles (id) on delete restrict;
alter table public.credit_balances drop constraint if exists credit_balances_user_id_fkey;
alter table public.credit_balances
  add constraint credit_balances_user_id_fkey foreign key (user_id) references public.profiles (id) on delete restrict;

-- The nightly check that every balance equals the sum of its ledger raises this.
alter table public.admin_alerts drop constraint if exists admin_alerts_kind_check;
alter table public.admin_alerts add constraint admin_alerts_kind_check
  check (kind in ('quota', 'auth', 'server_error', 'page_error', 'ledger_mismatch'));
