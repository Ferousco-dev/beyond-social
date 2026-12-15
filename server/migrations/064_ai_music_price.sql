-- AI background music from KIE (Suno): one request makes two tracks.
-- KIE charges 12 of its credits ($0.06) per request; admin-editable like every price.
insert into public.action_prices (action, provider, unit, cost_usd, credits) values
  ('ai_music', 'kie', 'request', 0.06, 10)
on conflict (action) do nothing;
