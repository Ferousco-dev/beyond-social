-- Kling 4.0 is a second video model an admin can switch to. It always makes
-- sound and costs KIE about $0.2125 a second at 1080p (kie.ai/kling-4-0,
-- December 2026), against $0.10 for Kling 3.0 without sound. Its credits keep
-- the same 60 credits to the dollar. A placeholder until a real KIE invoice.
insert into public.action_prices (action, provider, unit, cost_usd, credits) values
  ('video_generate_k4_second', 'kie', 'second', 0.2125, 13)
on conflict (action) do nothing;
