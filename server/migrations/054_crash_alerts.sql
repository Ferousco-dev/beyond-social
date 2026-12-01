-- Failures in our own code join the alert list: a request that ended in a
-- server error, and a page that showed its error screen. For these, provider
-- holds the route or page where it happened.
alter table public.admin_alerts drop constraint admin_alerts_kind_check;
alter table public.admin_alerts add constraint admin_alerts_kind_check
  check (kind in ('quota', 'auth', 'server_error', 'page_error'));
