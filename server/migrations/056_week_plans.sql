-- Five video ideas for each person each week, written by our AI when they ask
-- on New Video. One plan per person per ISO week, such as 2026-W49. Only the
-- API reads it, so row level security is on with no policy.
create table public.week_plans (
  user_id uuid not null,
  week text not null check (week ~ '^[0-9]{4}-W[0-9]{2}$'),
  ideas jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, week)
);

alter table public.week_plans enable row level security;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'auth') then
    execute
      'alter table public.week_plans add constraint week_plans_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade';
  end if;
end
$$;

-- Writing the week's ideas is one small AI text action, like filling the form.
insert into public.action_prices (action, provider, unit, cost_usd, credits) values
  ('week_plan', 'gemini', 'message', 0.0030, 1)
on conflict (action) do nothing;
