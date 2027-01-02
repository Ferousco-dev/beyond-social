-- 2 Jan 2027, the client's choice: each plan leaves him at least S$80 when a
-- member pays by card and uses every credit. A 30 second video is 390 credits,
-- so the plans hold 5, 12 and 24 of them. A year is twelve months' price, since
-- a discount would go under S$80. Each row only changes if it still holds the
-- value this project set, so a number an admin has since changed is left alone.
update public.plans set credits_per_month = 2000, month_cents = 13500, year_cents = 162000, updated_at = now()
  where id = 'starter' and credits_per_month = 600 and month_cents = 12900 and year_cents = 142800 and currency = 'sgd';

update public.plans set credits_per_month = 4700, month_cents = 20500, year_cents = 246000, updated_at = now()
  where id = 'creator' and credits_per_month = 1600 and month_cents = 24900 and year_cents = 262800 and currency = 'sgd';

update public.plans set credits_per_month = 9400, month_cents = 31900, year_cents = 382800, updated_at = now()
  where id = 'studio' and credits_per_month = 3500 and month_cents = 49900 and year_cents = 538800 and currency = 'sgd';
