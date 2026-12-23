# Deployment plan: one server, Cloudflare, no Supabase

Status: proposed to the client on 16 Dec 2026 (pages 3 and 4 of the pricing PDF). Waiting for approval. Nothing is bought or built.

The goal: remove Supabase, Render and Vercel. Everything runs on one VPS and Cloudflare, for about US$17 a month.

## The setup

```
Visitors -> Cloudflare: website on Workers (OpenNext)
                        firewall + Tunnel -> VPS: Go API + ffmpeg, Postgres
Visitors <-> R2 (videos, pictures) directly, with short-lived links from the API
VPS -> R2 nightly database backup + WAL in between
```

- The VPS has no open inbound port. Cloudflare Tunnel (`cloudflared`) is the only way in.
- Files never pass through the API: uploads and downloads go straight to R2. Cloudflare's free plan refuses request bodies over 100 MB and closes requests after 125 s, so ffmpeg work stays a background job the app polls.
- Do not cache video served from the VPS through the free CDN (Cloudflare's terms). Video from R2 is fine.

## What runs on the server (Docker)

| Container | Job |
|---|---|
| Go API with ffmpeg | the whole backend |
| Postgres 17 | the database, reachable only from the API |
| cloudflared | the Tunnel |

## Monthly cost (checked 16 Dec 2026, before tax)

| Item | Cost | Link |
|---|---|---|
| OVH VPS-2, Germany or France: 4 vCores, 8 GB, 75 GB NVMe, unlimited traffic (1 TB then 10 Mbps in APAC), weekly backup included | from US$8.50 | https://www.ovhcloud.com/en/vps/ |
| Cloudflare Workers Paid (the website) | US$5 | https://developers.cloudflare.com/workers/platform/pricing/ |
| Cloudflare R2, about 150 GB, first 10 GB free, no download fees | about US$3 | https://developers.cloudflare.com/r2/pricing/ |
| Cloudflare Free plan: proxy, DDoS, free managed WAF rules, 1 rate-limit rule, Tunnel | US$0 | https://www.cloudflare.com/plans/ |
| **Total** | **about US$17 (S$22)** | |

R2 rises from US$0.015 to US$0.0185 a GB-month; accounts opened before 1 Jan 2027 keep the old price until 15 Mar 2027.

Rejected: Hetzner CPX32 (€35.99, prices rose twice in 2026; the US$58 first draft), Contabo (CPU oversold, bad for ffmpeg), Oracle free tier (can reclaim idle boxes, allowance reportedly halved Aug 2026), keeping Supabase (the owner wants it gone).

## Replacing Supabase

| Supabase job today | Replacement |
|---|---|
| Postgres, with 11 references to `auth.users` and 8 to `auth.uid` in migrations | Postgres on the VPS, our own `users` table, ownership enforced in Go (RLS policies dropped) |
| Auth: email codes, password sign-in, reset (24 client files; API checks JWTs via JWKS; `internal/supabaseauth`) | Sign-in in the Go API, following the security rules in the owner's CLAUDE.md: access token in memory, refresh token in an HttpOnly Secure SameSite=Strict cookie, session id checked on every request, logout and password change end access at once |
| Storage (`internal/storage`, 4 client uploads) | Cloudflare R2 with presigned links |

No social sign-in and no Supabase realtime to replace. Existing users keep their passwords: copy the bcrypt hashes from `auth.users`, check them on sign-in, then rehash. Auth emails go out through our own email sender. The local test stack becomes a plain Postgres container instead of the 1 GB Supabase images.

## Backups (the owner sets these up)

- Nightly full database copy to R2, plus WAL shipped in between (pgBackRest or WAL-G), so at most a few minutes of data can be lost.
- Keep 30 days.
- Restore onto a spare box once a month to prove it works.
- Files already live in R2. OVH's weekly whole-server backup is a second safety net.

## Website off Vercel

OpenNext (https://opennext.js.org/cloudflare) builds the Next.js app into a Cloudflare Worker. It supports the App Router, route handlers and middleware. Next's image resizing needs Cloudflare Images (paid), so the 11 files that use `next/image` switch to unoptimized images or a custom loader.

## Order of work

1. Server: Docker, Postgres, Tunnel, backups to R2, one test restore.
2. Our own sign-in in Go, then files to R2. Fully tested; ask before adding any dependency (an S3 client, for example).
3. Move data in a short quiet window: users with password hashes, projects, files. Point the domain at Cloudflare.
4. Remove Supabase packages, keys and the Supabase e2e stack. Retire Render and Vercel.

Rough size: 1.5 to 2 weeks.

## Risks

- One server is one point of failure. If it dies, the app is down until it is rebuilt from R2 backups. Data stays safe.
- We own Postgres updates, disk space and restore tests.
- Email deliverability for sign-in codes moves to us.
