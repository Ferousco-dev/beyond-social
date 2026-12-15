-- YouTube Shorts join TikTok and Instagram in trending search.
alter table public.discoveries drop constraint if exists discoveries_platform_check;
alter table public.discoveries add constraint discoveries_platform_check check (platform in ('tiktok', 'instagram', 'youtube'));
alter table public.discovery_videos drop constraint if exists discovery_videos_platform_check;
alter table public.discovery_videos add constraint discovery_videos_platform_check check (platform in ('tiktok', 'instagram', 'youtube'));
