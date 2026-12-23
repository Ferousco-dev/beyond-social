-- 22 Dec 2026, from the client's second list: the Creator plan gives 1,600
-- credits a month, and the large pack is 1,600 credits for S$249. Each row
-- only changes if it still holds the value this project set, so a number an
-- admin has since changed in the console is left alone.
update public.plans set credits_per_month = 1600, updated_at = now()
  where id = 'creator' and credits_per_month = 1500;

update public.credit_packs set credits = 1600, price_cents = 24900, updated_at = now()
  where name = 'Large pack' and credits = 1500 and price_cents = 29900 and currency = 'sgd';
