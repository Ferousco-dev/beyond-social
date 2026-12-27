-- 27 Dec 2026, owner: nobody is held to a number of credits a day. A member
-- with over 12,000 credits had a 51 second video stop for an hour at the
-- 1,000 a day limit. 0 turns the limit off. A number of videos a day for each
-- plan will take its place once the client names it. The row only changes if
-- it still holds the value this project set, so a number an admin has since
-- changed in the console is left alone.
update public.credit_settings set value = 0, updated_at = now()
  where key = 'daily_user_limit' and value = 1000;
