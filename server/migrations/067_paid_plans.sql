-- Paid plans in Singapore dollars. Each plan adds credits for every paid month;
-- a yearly payment adds twelve months of credits at once. A card renews by
-- itself through a Stripe subscription. PayNow cannot renew by itself, so a
-- PayNow member pays for a month or a year at a time.
create table public.plans (
  id                 text primary key check (id ~ '^[a-z]{3,20}$'),
  name               text not null check (char_length(name) between 1 and 40),
  credits_per_month  integer not null check (credits_per_month between 1 and 1000000),
  month_cents        integer not null check (month_cents between 50 and 10000000),
  year_cents         integer not null check (year_cents between 50 and 100000000),
  currency           text not null default 'sgd' check (currency ~ '^[a-z]{3}$'),
  enabled            boolean not null default true,
  sort               integer not null default 0,
  updated_by         uuid references public.profiles (id) on delete set null,
  updated_at         timestamptz not null default now()
);

insert into public.plans (id, name, credits_per_month, month_cents, year_cents, sort) values
  ('starter', 'Starter', 600, 12900, 142800, 1),
  ('creator', 'Creator', 1500, 24900, 262800, 2),
  ('studio', 'Studio', 3500, 49900, 538800, 3)
on conflict (id) do nothing;

-- A subscription row with no plan is the old single Pro plan.
alter table public.subscriptions
  add column plan text references public.plans (id) on update cascade on delete restrict,
  add column billing_interval text check (billing_interval in ('month', 'year')),
  add column method text not null default 'card' check (method in ('card', 'paynow'));

-- Every plan payment: a PayNow checkout, or a paid card invoice. Each keeps its
-- own copy of the price and credits, so editing a plan never changes an earlier
-- payment, and the credits it added can be taken back on a refund.
create table public.plan_payments (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  plan               text not null references public.plans (id) on update cascade on delete restrict,
  plan_name          text not null,
  billing_interval   text not null check (billing_interval in ('month', 'year')),
  method             text not null check (method in ('card', 'paynow')),
  credits            integer not null check (credits > 0),
  amount_cents       integer not null check (amount_cents > 0),
  currency           text not null check (currency ~ '^[a-z]{3}$'),
  status             text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  credits_removed    integer not null default 0 check (credits_removed >= 0),
  stripe_session_id  text unique,
  stripe_invoice     text unique,
  payment_intent     text,
  period_start       timestamptz,
  period_end         timestamptz,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz,
  check (method <> 'card' or stripe_invoice is not null)
);
create index plan_payments_user_idx on public.plan_payments (user_id, created_at desc);
create index plan_payments_intent_idx on public.plan_payments (payment_intent) where payment_intent is not null;

alter table public.plans enable row level security;
alter table public.plan_payments enable row level security;

-- A pack checkout that failed or ran out of time is closed, not left pending.
alter table public.payments drop constraint payments_status_check;
alter table public.payments add constraint payments_status_check check (status in ('pending', 'paid', 'refunded', 'failed'));

-- The placeholder packs become the S$ packs from the pricing proposal, unless an
-- admin has already changed them.
update public.credit_packs set name = 'Small pack', credits = 200, price_cents = 4900, currency = 'sgd', updated_at = now()
  where name = 'Starter' and credits = 200 and price_cents = 1000 and currency = 'usd';
update public.credit_packs set name = 'Medium pack', credits = 600, price_cents = 12900, currency = 'sgd', updated_at = now()
  where name = 'Creator' and credits = 550 and price_cents = 2500 and currency = 'usd';
update public.credit_packs set name = 'Large pack', credits = 1500, price_cents = 29900, currency = 'sgd', updated_at = now()
  where name = 'Studio' and credits = 1800 and price_cents = 7500 and currency = 'usd';
alter table public.credit_packs alter column currency set default 'sgd';
