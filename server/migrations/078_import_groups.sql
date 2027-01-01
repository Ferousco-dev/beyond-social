-- 30 Dec 2026, client: Assets filled up with one card for every video import.
-- An import still holds its name and notes, which its video needs, but it is
-- not one of the properties a person keeps, so it gets no card.
alter table public.library_groups drop constraint library_groups_kind_check,
  add constraint library_groups_kind_check check (kind in ('', 'person', 'place', 'import'));

-- Nothing said which cards came from an import, so every card but the one from
-- setup steps aside. Its photos, name and notes are all kept, and any of its
-- photos can bring it back. One with notes and no photo has nothing to bring it
-- back with, so it stays.
update public.library_groups g set kind = 'import'
where g.kind = '' and (g.about = '' or exists (
  select 1 from public.library_assets a where a.group_id = g.id and a.kind not in ('face', 'voice')));
