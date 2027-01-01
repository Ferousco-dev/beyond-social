// Each guard is shown the mistake it was written for, so a guard that stops
// catching it fails here first.
import assert from "node:assert/strict";
import test from "node:test";

import { RULES, appPaths, clientValueImports, fieldsBesidePills, routeExists, secretFormsWithoutPost } from "./rules.mjs";

const rule = (id) => {
  const found = RULES.find((item) => item.id === id);
  assert.ok(found, `rule ${id} exists`);
  return found;
};

test("fixed-number-format catches a count written in the browser's own style", () => {
  assert.equal(rule("fixed-number-format").line('["Views", totals.views.toLocaleString()],'), true);
  assert.equal(rule("fixed-number-format").line('["Views", totals.views.toLocaleString("en-US")],'), false);
});

test("no-em-dash catches an em dash and passes a hyphen", () => {
  assert.equal(rule("no-em-dash").line('value={ok ? count : "—"}'), true);
  assert.equal(rule("no-em-dash").line('value={ok ? count : "-"}'), false);
});

test("no-blue-field-focus catches the old blue ring", () => {
  assert.equal(rule("no-blue-field-focus").line('className="h-11 focus:outline-2 focus:outline-primary"'), true);
  assert.equal(rule("no-blue-field-focus").line('className="h-11 focus:border-ink/30"'), false);
  assert.equal(rule("no-blue-field-focus").line('className="h-9 rounded-full border px-3.5 placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-primary"'), true);
  assert.equal(rule("no-blue-field-focus").line('className="btn focus-visible:outline-2 focus-visible:outline-primary"'), false);
});

test("no-bg-clip-text catches the timeline colour that painted nothing", () => {
  assert.equal(rule("no-bg-clip-text").line('text: { label: "Text", Icon: Type, colour: "bg-clip-text" },'), true);
  assert.equal(rule("no-bg-clip-text").line('text: { label: "Text", Icon: Type, colour: "bg-(--color-clip-text)" },'), false);
});

test("no-double-field-focus catches a ring stacked on a border", () => {
  assert.equal(rule("no-double-field-focus").line('.bs-auth input:focus-visible { outline: 0; box-shadow: 0 0 0 3px rgb(0 102 255 / 0.22), inset 0 0 0 1.5px #0066ff; }'), true);
  assert.equal(rule("no-double-field-focus").line('.bs-auth input:focus { outline: 0; box-shadow: inset 0 0 0 1.5px rgb(10 26 56 / 0.3); }'), false);
});

test("no-field-glow catches the thick glow on a field and passes a thin line or a button's keyboard ring", () => {
  assert.equal(rule("no-field-glow").line('"border border-hairline focus:border-ink/30 focus:ring-4 focus:ring-ink/5"'), true);
  assert.equal(rule("no-field-glow").line('"border border-hairline focus:border-ink/30 focus:outline-none"'), false);
  assert.equal(rule("no-field-glow").line('"rounded-full group-focus-visible:ring-2 group-focus-visible:ring-ink/40"'), false);
});

test("no-slider-outline catches the outline around the length slider and passes an ordinary button", () => {
  assert.equal(rule("no-slider-outline").line('"rounded-full bg-ink/10 peer-focus-visible:outline-2 peer-focus-visible:outline-primary"'), true);
  assert.equal(rule("no-slider-outline").line('"rounded-full bg-ink/10 focus-visible:outline-2"'), false);
});

test("no-icon-button-ring catches the blue ring on the three dots and passes the grey fill", () => {
  assert.equal(rule("no-icon-button-ring").line('className="inline-flex size-8 rounded-full text-ink-soft hover:bg-cloud focus-visible:outline-2 focus-visible:outline-primary"'), true);
  assert.equal(rule("no-icon-button-ring").line('className="inline-flex size-8 rounded-full text-ink-soft hover:bg-cloud focus-visible:bg-cloud focus-visible:outline-none"'), false);
});

test("pill-buttons catches a square button and passes a pill or a card", () => {
  assert.equal(rule("pill-buttons").line('className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-ink-soft"'), true);
  assert.equal(rule("pill-buttons").line('className="inline-flex h-9 items-center rounded-[10px] px-3 text-sm hover:bg-cloud"'), true);
  assert.equal(rule("pill-buttons").line('className="inline-flex size-8 items-center justify-center rounded-full text-ink-soft"'), false);
  assert.equal(rule("pill-buttons").line('className="group flex h-full flex-col rounded-2xl border bg-paper"'), false);
  assert.equal(rule("pill-buttons").line('<span className="inline-flex size-10 items-center justify-center rounded-xl bg-cloud">'), false);
});

test("no-black-action-buttons catches a black button and passes the blue one", () => {
  assert.equal(rule("no-black-action-buttons").line('className="inline-flex h-9 rounded-full bg-ink px-4 text-xs text-canvas"'), true);
  assert.equal(rule("no-black-action-buttons").line('className="btn btn-primary btn-sm"'), false);
  assert.equal(rule("no-black-action-buttons").line('className="focus:bg-ink focus:text-canvas"'), false);
});

test("no-decorative-dot catches a small blue dot", () => {
  assert.equal(rule("no-decorative-dot").line('<span className="size-1.5 shrink-0 rounded-full bg-primary" />'), true);
  assert.equal(rule("no-decorative-dot").line('<span className="size-10 rounded-full bg-primary" />'), false);
});

test("no-sparkle-ai-icon catches the sparkle AI icon and allows the bulb", () => {
  assert.equal(rule("no-sparkle-ai-icon").line('import { ArrowUp, Sparkles, Undo2 } from "lucide-react";'), true);
  assert.equal(rule("no-sparkle-ai-icon").line('<WandSparkles className="size-4" />'), true);
  assert.equal(rule("no-sparkle-ai-icon").line('import { ArrowUp, Lightbulb } from "lucide-react";'), false);
});

test("no-our-ai-copy catches \"our AI\" in copy and leaves legal pages alone", () => {
  const ourAI = rule("no-our-ai-copy");
  assert.equal(ourAI.line('setProblem("Our AI could not plan your week. Try again.");'), true);
  assert.equal(ourAI.line("Everything our AI does uses credits."), true);
  assert.equal(ourAI.line('setProblem("Your week could not be planned. Try again.");'), false);
  assert.equal(ourAI.files.test("src/features/new-video/components/week-plan.tsx"), true);
  assert.equal(ourAI.files.test("src/lib/legal/privacy.ts"), false);
});

test("no-letter-platform-logo catches a letter standing in for a platform logo", () => {
  assert.equal(rule("no-letter-platform-logo").line('<span className="grid size-5 rounded-full bg-black text-white">T</span>'), true);
  assert.equal(rule("no-letter-platform-logo").line('<PlatformLogo platform="tiktok" className="size-4" />'), false);
  assert.equal(rule("no-letter-platform-logo").line('<span className="rounded-full px-2">Today</span>'), false);
});

test("no-video-model-chooser catches a way to pick the video model on the Admin page", () => {
  assert.equal(rule("no-video-model-chooser").line('<input type="radio" name="video-engine" value="" />'), true);
  assert.equal(rule("no-video-model-chooser").line('{ value: "kling-4.0", label: "Kling 4.0" },'), true);
  assert.equal(rule("no-video-model-chooser").line("{ engine: settings.engine, auto_engines: settings.autoEngines }"), true);
  assert.equal(rule("no-video-model-chooser").line('{ value: "", label: "Kling avatar (current)" },'), false);
  assert.equal(rule("no-video-model-chooser").scope.test("src/features/admin-console/components/video-model-form.tsx"), true);
  assert.equal(rule("no-video-model-chooser").scope.test("src/features/new-video/components/video-box.tsx"), false);
});

test("no-old-logo catches the old logo files", () => {
  assert.equal(rule("no-old-logo").line('<img src="/brand/logo-mark-light.png" />'), true);
  assert.equal(rule("no-old-logo").line('<Image src="/brand/logo-b-navy.png" />'), false);
});

test("links-to-real-pages finds app paths and checks them against routes", () => {
  const routes = ["/dashboard/admin", "/dashboard/admin/users", "/dashboard/admin/users/[id]"];
  assert.deepEqual(appPaths('{ href: "/dashboard/admin/docs" as Route }'), ["/dashboard/admin/docs"]);
  assert.equal(routeExists("/dashboard/admin/docs", routes), false);
  assert.equal(routeExists("/dashboard/admin/users", routes), true);
  assert.equal(routeExists("/dashboard/admin/users/abc", routes), true);
  assert.deepEqual(appPaths("href={`/dashboard/admin/users/${id}`}"), []);
  assert.deepEqual(appPaths('href="/dashboard/admin/users?segment=new"'), ["/dashboard/admin/users"]);
});

test("client-values-into-server catches a constant but allows a component", () => {
  const fromClient = () => true;
  const page = 'import { SpendView, WINDOWS, everyDay } from "./spend-view";\n';
  const hits = clientValueImports(page, fromClient);
  assert.equal(hits.length, 1);
  assert.deepEqual(hits[0].names, ["WINDOWS", "everyDay"]);
  assert.deepEqual(clientValueImports('import { SpendView } from "./spend-view";', fromClient), []);
  assert.deepEqual(clientValueImports('import type { Window } from "./spend-view";', fromClient), []);
  assert.deepEqual(clientValueImports('"use client";\nimport { WINDOWS } from "./spend-view";', fromClient), []);
});

test("no-provider-names-in-copy catches a model name in copy and leaves admin and legal alone", () => {
  const names = rule("no-provider-names-in-copy");
  assert.equal(names.line('  video_generate_k4_second: { name: "Generate a video with Kling 4.0", per: "each second" },'), true);
  assert.equal(names.line("<p>Made with Gemini</p>"), true);
  assert.equal(names.line('  video_generate_k4_second: { name: "Generate a video, best quality", per: "each second" },'), false);
  assert.equal(names.line('generator: "kie",'), false);
  assert.equal(names.line("   * The search runs on the Go API, which calls Apify."), false);
  assert.equal(names.files.test("src/features/settings/price-names.ts"), true);
  assert.equal(names.files.test("src/features/admin-console/action-names.ts"), false);
  assert.equal(names.files.test("src/app/dashboard/admin/alerts/page.tsx"), false);
  assert.equal(names.files.test("src/lib/legal/privacy.ts"), false);
});

test("icons-are-hugeicons catches Lucide and other icon sets", () => {
  assert.equal(rule("icons-are-hugeicons").line('import { Play, X } from "lucide-react";'), true);
  assert.equal(rule("icons-are-hugeicons").line('import { FaPlay } from "react-icons/fa";'), true);
  assert.equal(rule("icons-are-hugeicons").line('import { PlayIcon } from "@heroicons/react/24/solid";'), true);
  assert.equal(rule("icons-are-hugeicons").line('import { Play, X } from "@/components/icons";'), false);
});

test("no-inter-font catches Inter in CSS, next/font and links", () => {
  assert.equal(rule("no-inter-font").line('  --font-sans: var(--font-geist-sans), "Inter", ui-sans-serif;'), true);
  assert.equal(rule("no-inter-font").line("body { font-family: Inter, sans-serif; }"), true);
  assert.equal(rule("no-inter-font").line('import { Inter } from "next/font/google";'), true);
  assert.equal(rule("no-inter-font").line('<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400" />'), true);
  assert.equal(rule("no-inter-font").line('  --font-sans: var(--font-satoshi), ui-sans-serif, system-ui;'), false);
  assert.equal(rule("no-inter-font").line("const interval = setInterval(tick, 1000);"), false);
});

test("satoshi-only catches Google fonts and Geist Sans", () => {
  assert.equal(rule("satoshi-only").line('import { Archivo, Familjen_Grotesk } from "next/font/google";'), true);
  assert.equal(rule("satoshi-only").line('import { GeistSans } from "geist/font/sans";'), true);
  assert.equal(rule("satoshi-only").line('import localFont from "next/font/local";'), false);
});

test("no-sparkle-ai-icon also catches the Hugeicons sparkle and wand", () => {
  assert.equal(rule("no-sparkle-ai-icon").line("<Icon icon={SparklesIcon} />"), true);
  assert.equal(rule("no-sparkle-ai-icon").line("<Icon icon={MagicWand01Icon} />"), true);
  assert.equal(rule("no-sparkle-ai-icon").line("<Icon icon={Idea01Icon} />"), false);
});

test("one-send-button catches a hand-made send button but not the shared one", () => {
  const send = rule("one-send-button");
  assert.equal(send.line('              aria-label="Send"'), true);
  assert.equal(send.line('<button type="button" onClick={stop} aria-label="Stop">'), true);
  assert.equal(send.line('aria-label="Send to TikTok"'), false);
  assert.equal(send.files.test("src/components/ui/send-button.tsx"), false);
  assert.equal(send.files.test("src/features/studio/components/panels/ai-panel.tsx"), true);
});

test("no-typed-price catches a price typed into a screen but not one read from the server", () => {
  const price = rule("no-typed-price");
  assert.equal(price.line('{busy ? `${step.label}…` : "Make music · 10 credits"}'), true);
  assert.equal(price.line("Captions cost 1 credit each"), true);
  assert.equal(price.line("{credits} credits"), false);
  assert.equal(price.line('<PaidButton action="ai_music" label="Make music" />'), false);
});

test("secret-forms-post catches the sign-in form that put the password in the address", () => {
  const old = '<form noValidate onSubmit={handleSubmit(onSubmit)} className="flex">\n  <PasswordField id="password" />\n</form>';
  assert.deepEqual(secretFormsWithoutPost(old), [1]);
  const multiline = '<form\n  onSubmit={(event) => { event.preventDefault(); }}\n>\n  <input type="password" />\n</form>';
  assert.deepEqual(secretFormsWithoutPost(multiline), [1]);
  assert.deepEqual(secretFormsWithoutPost('<form method="post" onSubmit={(e) => go(e)}>\n  <PasswordField id="password" />\n</form>'), []);
  assert.deepEqual(secretFormsWithoutPost('<form onSubmit={search}>\n  <input type="search" />\n</form>'), []);
});

test("plain-error-words catches messages about servers and the team", () => {
  assert.equal(rule("plain-error-words").line('return failure(503, "unavailable", "Could not reach the server just now.");'), true);
  assert.equal(rule("plain-error-words").line('setStep({ kind: "failed", message: "Something went wrong while making the music." });'), true);
  assert.equal(rule("plain-error-words").line('return failure(503, "unavailable", "We could not reach Beyond Social just now. Check your internet connection and try again.");'), false);
  assert.equal(rule("plain-error-words").line('logger.error("the server sent something unexpected", { path });'), false);
});

test("sticky-safe-pages catches a page wrapper that switches sticky off", () => {
  assert.equal(rule("sticky-safe-pages").line('<div className="light-surface min-h-dvh overflow-x-hidden bg-canvas text-ink">'), true);
  assert.equal(rule("sticky-safe-pages").line('<div className="min-h-dvh overflow-x-clip bg-canvas text-ink">'), false);
});

test("no-clouds catches a cloud picture or layer and allows the cloud colour", () => {
  assert.equal(rule("no-clouds").line('.bs-sky { background: #3f83ee url("/brand/pixel-clouds.png") center 70% / cover no-repeat; }'), true);
  assert.equal(rule("no-clouds").line('<div aria-hidden className="bs-cta-clouds absolute inset-x-0 bottom-0" />'), true);
  assert.equal(rule("no-clouds").line('className="text-ink-soft hover:bg-cloud hover:text-ink"'), false);
});

test("logo-weight-matches-mark catches bold letters beside the thinner mark", () => {
  assert.equal(rule("logo-weight-matches-mark").line('<span className={cn("inline-flex items-baseline text-[19px] font-bold leading-none", className)}>'), true);
  assert.equal(rule("logo-weight-matches-mark").line('<span className={cn("inline-flex items-baseline text-[19px] font-medium leading-none", className)}>'), false);
});

test("phone-side-padding catches a public section too close to the screen edge", () => {
  assert.equal(rule("phone-side-padding").line('<section className="mx-auto w-full max-w-6xl px-5 pt-28 sm:px-6">'), true);
  assert.equal(rule("phone-side-padding").line('<section className="mx-auto w-full max-w-6xl px-6 pt-28">'), false);
});

test("own-search-address catches a site-wide canonical in the root layout", () => {
  assert.equal(rule("own-search-address").line('  alternates: { canonical: "/" },'), true);
  assert.equal(rule("own-search-address").line('  robots: { index: true, follow: true },'), false);
});

test("button-pair-widths catches a landing button sized by hand and passes one left to its pair", () => {
  assert.equal(rule("button-pair-widths").line('<Link href="/signup" className="home-btn-white w-full sm:w-auto">'), true);
  assert.equal(rule("button-pair-widths").line('<a href="#how" className="home-btn-glass flex-1 sm:flex-none">'), true);
  assert.equal(rule("button-pair-widths").line('<Link href="/signup" className="home-btn-white shrink-0 self-start sm:self-auto">'), true);
  assert.equal(rule("button-pair-widths").line('<Link href="/signup" className="home-btn-white">'), false);
  assert.equal(rule("button-pair-widths").line('<div className="home-btn-pair mt-9">'), false);
  assert.equal(rule("button-pair-widths").line('className={popular ? "home-btn-brand bs-pr-btn" : "bs-btn-outline bs-pr-btn"}'), false);
});

test("no-storage-note catches a line about how long a copy is kept", () => {
  assert.equal(rule("no-storage-note").line('<p className="text-xs text-ink-soft">We keep a copy for 24 hours to play and trim it, then delete it.</p>'), true);
  assert.equal(rule("no-storage-note").line('<p className="text-sm font-medium text-ink">Length</p>'), false);
});

test("progress-keeps-its-start catches a job banner that forgets when the job began", () => {
  assert.equal(rule("progress-keeps-its-start").line('<GenerationProgress reported={progress} running={!paused} label="Long video generation" />'), true);
  assert.equal(rule("progress-keeps-its-start").line('<GenerationProgress reported={progress} running={!paused} startedAt={generation.startedAt} />'), false);
});

test("no-whole-logo-pack catches a page importing every logo", () => {
  const pack = rule("no-whole-logo-pack");
  assert.equal(pack.line('import { siFacebook, siInstagram, type SimpleIcon } from "simple-icons";'), true);
  assert.equal(pack.line('import { PLATFORM_MARKS } from "./platform-marks";'), false);
  assert.equal(pack.files.test("src/components/brand/platform-logo.tsx"), true);
  assert.equal(pack.files.test("src/components/brand/platform-marks.test.ts"), false);
});

test("no-heavy-first-load catches big libraries loaded with the page", () => {
  const heavy = rule("no-heavy-first-load");
  assert.equal(heavy.line('import { createClient } from "@/lib/supabase/client";'), true);
  assert.equal(heavy.line('import { zodResolver } from "@hookform/resolvers/zod";'), true);
  assert.equal(heavy.line('import { driver, type Driver } from "driver.js";'), true);
  assert.equal(heavy.line('import { socketSession } from "./socket-session";'), true);
  assert.equal(heavy.line('import { type Driver, type driver as startDriver } from "driver.js";'), false);
  assert.equal(heavy.line('  void import("./driver-library").then((library) => open(library.driver));'), false);
  assert.equal(heavy.line('import { browserSupabase } from "@/lib/supabase/on-demand";'), false);
  assert.equal(heavy.files.test("src/features/asset-groups/upload.ts"), true);
  assert.equal(heavy.files.test("src/lib/supabase/server.ts"), false);
  assert.equal(heavy.files.test("src/features/auth/components/header-auth-actions.tsx"), false);
});

test("moves-stay-hidden catches the stick figure being shown to people", () => {
  const hidden = rule("moves-stay-hidden");
  assert.equal(hidden.line('        {moves !== null && sent.reference_media_id !== "" ? ('), true);
  assert.equal(hidden.line("  const movesUrl = useLoad(() => referenceVideoUrl(movesId), movesId || null);"), true);
  assert.equal(hidden.line('  const referenceUrl = useLoad(() => referenceVideoUrl(copied?.mediaId ?? ""), copied?.mediaId ?? null);'), false);
});

test("consent-is-one-tick catches approval asked for under each file", () => {
  const consent = rule("consent-is-one-tick");
  assert.equal(consent.line("      Confirm consent"), true);
  assert.equal(consent.line('  return <ConsentButton onConsent={onConsent} className="mt-1.5" />;'), true);
  assert.equal(consent.line('          <ConsentCheck checked={agreed} label="I have permission to use these"'), false);
  assert.equal(consent.files.test("src/features/asset-library/components/asset-tile.tsx"), true);
});

test("empty-name-says-name-it catches an example shown as if it were the file's name", () => {
  const named = rule("empty-name-says-name-it");
  assert.equal(named.line('  photo: { legend: "Photos, 3 or more", add: "Add photos", example: "Living room", accept: PHOTO_TYPES },'), true);
  assert.equal(named.line("                    placeholder={words.example}"), true);
  assert.equal(named.line('                    placeholder="Name it"'), false);
  assert.equal(named.files.test("src/features/onboarding/components/home-files.tsx"), true);
});

test("a tall field beside a shorter pill button is caught", () => {
  const save = '<button type="submit" disabled={typed.trim() === ""} className="btn btn-primary btn-md shrink-0">';
  assert.deepEqual(fieldsBesidePills(`<Input autoFocus value={typed} onChange={(event) => setTyped(event.target.value)} />\n  ${save}`), [1]);
  assert.deepEqual(fieldsBesidePills(`<Input className="h-8 text-xs" value={typed} />\n  ${save}`), []);
  assert.deepEqual(fieldsBesidePills(`<input className="h-9 bg-transparent" value={typed} />\n  ${save}`), []);
});
