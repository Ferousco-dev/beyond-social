-- The four Seedance models an admin can switch to (owner, 24 Dec 2026). Each
-- is priced by the second at 720p, at what KIE charges with no reference
-- video (kie.ai, read 24 Dec 2026; 1 KIE credit is $0.005), and keeps the same
-- 60 credits to the dollar as the other models:
--   Seedance 2.5       63 KIE credits a second  = $0.315
--   Seedance 2.0       41                       = $0.205
--   Seedance 2.0 Fast  24.8                     = $0.124
--   Seedance 2.0 Mini  8.2                      = $0.041
-- KIE marks the 2.5 price as beta. Placeholders until a real KIE invoice.
-- A row that is already there, with a price an admin set, is left as it is.
insert into public.action_prices (action, provider, unit, cost_usd, credits) values
  ('video_generate_seedance_second', 'kie', 'second', 0.315, 19),
  ('video_generate_seedance2_second', 'kie', 'second', 0.205, 13),
  ('video_generate_seedance2_fast_second', 'kie', 'second', 0.124, 8),
  ('video_generate_seedance2_mini_second', 'kie', 'second', 0.041, 3)
on conflict (action) do nothing;
