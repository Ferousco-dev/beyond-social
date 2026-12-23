import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { NextConfig } from "next";

const require = createRequire(import.meta.url);
const monorepoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const isDev = process.env.NODE_ENV !== "production";

// The browser talks to the Go API directly in two places: the live-status
// WebSocket and the phone recorder. Both need the API in connect-src.
const apiOrigins = (() => {
  try {
    const url = process.env.NEXT_PUBLIC_API_URL ? new URL(process.env.NEXT_PUBLIC_API_URL) : null;
    return url ? `${url.origin} ${url.origin.replace(/^http/, "ws")}` : "";
  } catch {
    return "";
  }
})();

/**
 * A build for the end-to-end test stack (e2e/stack.sh): the site is served at
 * a plain-http loopback address and talks to a local Supabase. Only that build
 * gets the local Supabase in its policy and skips upgrading requests to https;
 * a production build has an https app address, so its policy is unchanged.
 */
const loopbackBuild = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/u.test((process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/u, ""));
const localSupabase = (() => {
  if (!loopbackBuild) return "";
  try {
    const origin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
    return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/u.test(origin) ? origin : "";
  } catch {
    return "";
  }
})();
const devStorage = isDev ? " http://127.0.0.1:54321" : localSupabase ? ` ${localSupabase}` : "";

// Scoped Content-Security-Policy. Scripts still allow 'unsafe-inline' because
// the App Router injects inline bootstrap scripts without a nonce; tightening
// this to a nonce-based policy is tracked in docs/production-readiness.md.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  /*
   * The local stack serves storage over plain http on another port, so a signed
   * url for an uploaded photo or a rendered video is neither 'self' nor https:
   * and the browser drops it. It shows up as a broken thumbnail rather than as
   * an error, which reads like a failed upload.
   *
   * Only in development. Production storage is https and already covered.
   */
  `img-src 'self' data: blob: https:${devStorage}`,
  `media-src 'self' blob: https:${devStorage}`,
  "font-src 'self' data:",
  // blob: is the editor reading its own cached copy of a video (frame decoder, export); the page makes those addresses itself.
  // The local Supabase stack is a development concern. Shipping it in the
  // production policy let any script on the page reach a service on the
  // visitor's own machine, which is a hole opened for our convenience and paid
  // for by them.
  `connect-src 'self' blob: https://*.supabase.co wss://*.supabase.co https://api.kie.ai${apiOrigins ? ` ${apiOrigins}` : ""}${
    isDev ? " http://127.0.0.1:54321 ws://127.0.0.1:54321" : localSupabase ? ` ${localSupabase} ${localSupabase.replace(/^http/u, "ws")}` : ""
  }`,
  /*
   * The one iframe in the product is the Discover player, and there was no
   * frame-src at all, so it fell back to `default-src 'self'` and the browser
   * blocked every embed. The feed rendered its posters and then nothing
   * happened on a tap, which reads as a broken player rather than a policy.
   *
   * Named hosts rather than a wildcard: these are the platforms the scrapers
   * cover, and the embed URLs are composed from validated ids.
   */
  "frame-src 'self' https://www.tiktok.com https://www.instagram.com https://www.youtube-nocookie.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isDev || loopbackBuild ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    // Camera and microphone are allowed for this origin only: recording a
    // voice clip and recording an avatar are both features of the app, and an
    // empty list blocks every origin including ours, so the browser refuses
    // before it can even ask, arriving as the same error a user denial would
    // produce. Camera used to be closed here on the belief nothing used it,
    // which stopped webcam avatar recording from working at all in
    // production. Location and topics stay closed: nothing here uses them.
    value: "camera=(self), microphone=(self), geolocation=(), browsing-topics=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

const nextConfig: NextConfig = {
  /*
   * Development builds into its own directory.
   *
   * `next dev` and `next build` both write to `.next` by default, so running
   * the build, or `pnpm verify` which runs it, while a dev server is up
   * replaces the chunks that server is serving. The running page then asks for
   * files that no longer exist and the browser refuses what it does get,
   * because a 404 from the dev server comes back as text/plain rather than as
   * javascript. It reads as a corrupted app rather than as two tools writing to
   * one folder, and the only cure was stopping everything and deleting `.next`.
   *
   * Production is untouched: Vercel builds with NODE_ENV=production, so the
   * output directory there is still `.next`.
   */
  distDir: isDev ? ".next-dev" : ".next",
  experimental: {
    /**
     * Next 15 caches dynamic segments on the client for 0 seconds by default, so
     * going back to a page you were just on refetches the whole thing. Five
     * minutes makes back, forward, and repeat navigation instant. Mutations call
     * router.refresh or revalidatePath, which drop this cache, so edits still show.
     */
    staleTimes: { dynamic: 300, static: 600 },
  },
  reactStrictMode: true,
  poweredByHeader: false,
  // The env package ships as TypeScript source, so Next must transpile it.
  transpilePackages: ["@beyond-social/env"],
  typedRoutes: true,
  images: {
    formats: ["image/avif", "image/webp"],
    // Marketing imagery is served from Unsplash's CDN.
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "**.supabase.co" },
      ...(isDev ? [{ protocol: "http" as const, hostname: "127.0.0.1", port: "54321" }] : []),
    ],
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        source: "/brand/hero-tour-:version(\\d+).:kind(mp4|jpg)",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  /**
   * The pictures and the voice moved out of settings and onto the assets page.
   * Permanent, because they are not coming back: these were linked from the
   * onboarding checklist and are the kind of page someone bookmarks.
   */
  async redirects() {
    return [
      // /dashboard is only a doorway to New Video. Answering here, before anything renders,
      // saves a whole server render of the dashboard frame and its API calls.
      { source: "/dashboard", destination: "/dashboard/new", permanent: false },
      { source: "/dashboard/settings/brand", destination: "/dashboard/assets", permanent: true },
      { source: "/dashboard/settings/voice", destination: "/dashboard/assets", permanent: true },
    ];
  },
  /*
   * @hookform/resolvers/zod imports "zod/v4/core" but declares no zod peer, and
   * pnpm's strict layout does not hoist our direct zod dependency to it, so
   * `next build` fails with "Can't resolve 'zod/v4/core'". Pointing that one
   * specifier at the zod this app already depends on fixes it without a second copy.
   */
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, "zod/v4/core": require.resolve("zod/v4/core") };
    return config;
  },
  // Pin file tracing to the monorepo root; otherwise Next can infer the wrong
  // root when other lockfiles exist elsewhere on the machine.
  outputFileTracingRoot: monorepoRoot,
};

export default nextConfig;
