-- Seedance 2.5 and HappyWan are video models an admin can switch on. KIE
-- bills both per second (docs.kie.ai, December 2026) but the exact rate is not
-- confirmed, so both start switched off with no credits. An admin sets the
-- price on the pricing page before either can be chosen.
insert into public.action_prices (action, provider, unit, cost_usd, credits, enabled) values
  ('video_generate_seedance_second', 'kie', 'second', 0, 0, false),
  ('video_generate_happywan_second', 'kie', 'second', 0, 0, false)
on conflict (action) do nothing;
