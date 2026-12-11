-- Extra usage was offered with a 500 credit monthly cap, less than one 1:30
-- video (about 540). Offer 2,000 instead. Only the old default changes; a value
-- an admin has set is left alone. Users who already chose a cap keep theirs.
update public.credit_settings set value = 2000 where key = 'overage_default_cap' and value = 500;
