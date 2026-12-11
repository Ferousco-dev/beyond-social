-- The Pro limits were 40 points every five hours and 120 a week. One 15 second
-- clip costs 90 points, so a Pro user could make about one clip a week and no
-- 1:30 video (about 540 points) at all. Raise them so one long video fits in a
-- sitting and three or four in a week. Only rows still holding the old defaults
-- change, so a value an admin has already set is left alone.
update public.credit_settings set value = 600 where key = 'pro_limit_five_hour' and value = 40;
update public.credit_settings set value = 1500 where key = 'pro_limit_week' and value = 120;
