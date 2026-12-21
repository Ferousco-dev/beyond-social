-- Pro, the old plan that counted use in five hour and weekly windows instead of
-- credits, is retired. Every account still on it moves to Studio. Each member
-- whose Pro was in force gets one month of Studio credits once, written to the
-- ledger like any other grant, so every balance still equals the sum of its ledger.

create temporary table retired_pro as
select s.user_id,
       ((s.status in ('active', 'trialing') and (s.method = 'card' or s.current_period_end > now()))
        or (s.status = 'past_due' and s.current_period_end + interval '3 days' > now())) as in_force
from public.subscriptions s
where s.plan is null;

insert into public.credit_balances (user_id)
select user_id from retired_pro where in_force
on conflict (user_id) do nothing;

with granted as (
  update public.credit_balances b
  set balance = b.balance + p.credits_per_month, updated_at = now()
  from retired_pro r, public.plans p
  where r.in_force and b.user_id = r.user_id and p.id = 'studio'
  returning b.user_id, b.balance, p.credits_per_month
)
insert into public.credit_ledger (user_id, kind, amount, balance_after, idempotency_key, reason)
select user_id, 'grant', credits_per_month, balance, 'retire-pro:' || user_id::text, 'Pro moved to Studio: one month of Studio credits'
from granted;

update public.subscriptions s
set plan = 'studio', billing_interval = coalesce(s.billing_interval, 'month'), updated_at = now()
from retired_pro r
where s.user_id = r.user_id;

drop table retired_pro;

-- The Pro limits, its price and its extra-usage cap no longer apply to anyone.
delete from public.credit_settings
where key in ('pro_limit_five_hour', 'pro_limit_week', 'pro_price_cents', 'overage_default_cap');
