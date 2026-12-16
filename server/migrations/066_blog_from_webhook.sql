-- Posts that arrived from an outside writing tool (BabyLoveGrowth). Only
-- these may be replaced when the tool sends the same slug again, so a resent
-- article can never overwrite or publish a post an admin wrote.
alter table public.blog_posts add column from_webhook boolean not null default false;
