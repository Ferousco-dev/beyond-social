-- A search remembers the country TikTok searches from and the industry that ranks results.
alter table public.discoveries add column if not exists country text check (country ~ '^[A-Z]{2}$');
alter table public.discoveries add column if not exists industry text check (char_length(industry) <= 60);
