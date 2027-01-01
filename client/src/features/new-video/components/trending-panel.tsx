"use client";

import { PaidButton } from "@/components/billing/paid-button";
import { ProgressBar, useEstimatedProgress } from "@/components/ui/progress-bar";
import { useRouter } from "next/navigation";
import { type Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";

import {
  INDUSTRIES,
  INDUSTRY_MAX,
  OTHER_INDUSTRY,
} from "@/features/auth/schemas";
import { clearDraft } from "@/features/generate-form/draft";
import { REFERENCE_KEY } from "@/features/generate-form/reference-script";
import { creditsChanged } from "@/features/billing/live-balance";
import { useSearchHistory } from "@/features/discover/hooks/use-search-history";
import { PLATFORM_NAME } from "@/features/discover/lib/platforms";
import { searchSocial } from "@/features/discover/search-actions";
import { scrapePostFromUrl } from "@/features/discover/url-actions";
import {
  SLOW_SEARCH_MS,
  TYPICAL_SEARCH_SECONDS,
  waitForDiscovery,
} from "@/features/discover/wait-for-discovery";
import {
  isYouTubeLink,
  looksLikeUrl,
  parseShortLink,
  parseSocialUrl,
} from "@/lib/social-scrape/url";
import type { DiscoverPost } from "@/features/discover/types";
import { cn } from "@/lib/utils";
import { Select } from "@/components/ui/select";

import { CountryPicker } from "./country-picker";
import { countryCode, OTHER_COUNTRY } from "../countries";
import { ReferencePreview } from "./reference-preview";
import { type ReferenceChoice } from "../reference-choice";
import { ResultGroup } from "./result-group";
import { splitPosts } from "../lib";

/** The most a search returns on a paid plan; the server caps every search at this. */
const PRO_RESULTS = 30;

const PLATFORMS = [
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
  { id: "youtube", label: "YouTube" },
] as const;

const fieldClass =
  "h-11 w-full rounded-[10px] border border-hairline bg-paper px-3 text-sm text-ink focus:outline-none focus:border-ink/30";

/**
 * Find a video to copy the idea of: industry, country, platform and a search
 * box, then results grouped by kind. The chosen video goes straight to the
 * form, which writes the script from it in the background.
 */
export function TrendingPanel({
  signupIndustry,
  plan,
  note = "",
  withTransform = false,
  onResults,
}: {
  signupIndustry: string;
  plan: string;
  /** What searching allows on this plan, for free accounts only. */
  note?: string;
  /** Discover also offers turning a found video into a new one. */
  withTransform?: boolean;
  /** Told whether videos are showing, so a sheet can widen for them. */
  onResults?: (showing: boolean) => void;
}) {
  const router = useRouter();
  // Start from the industry chosen at sign-up; one outside the list reopens as Other.
  const listed = INDUSTRIES.some((item) => item === signupIndustry);
  const [industryChoice, setIndustryChoice] = useState<string>(
    signupIndustry === ""
      ? (INDUSTRIES[0] ?? "")
      : listed
        ? signupIndustry
        : OTHER_INDUSTRY,
  );
  const [customIndustry, setCustomIndustry] = useState(
    listed ? "" : signupIndustry,
  );
  const [countryChoice, setCountryChoice] = useState("Worldwide");
  const [customCountry, setCustomCountry] = useState("");
  const [platform, setPlatform] =
    useState<(typeof PLATFORMS)[number]["id"]>("tiktok");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const latestSearch = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPostsState] = useState<readonly DiscoverPost[] | null>(null);
  const setPosts = (next: readonly DiscoverPost[] | null): void => {
    setPostsState(next);
    onResults?.(next !== null && next.length > 0);
  };
  const [selectedPost, setSelectedPost] = useState<DiscoverPost | null>(null);
  const { history, remember, clear } = useSearchHistory();

  async function openLink(text: string, run: number) {
    if (isYouTubeLink(text)) {
      router.push(
        `/dashboard/new?option=link&link=${encodeURIComponent(text)}` as Route,
      );
      return;
    }
    const social = parseSocialUrl(text) ?? parseShortLink(text);
    if (!social) {
      setError(
        "That link is not a TikTok, Instagram or YouTube video. Open the post, tap Share, copy the link, and paste it here.",
      );
      return;
    }
    const result = await scrapePostFromUrl({ url: social.url });
    if (result.status !== "started") {
      setError(
        result.status === "unconfigured"
          ? "Search is not available right now."
          : result.status === "unrecognised"
            ? "That link is not a TikTok, Instagram or YouTube video."
            : result.message,
      );
      return;
    }
    const done = await waitForDiscovery(result.id, isLatest(run));
    creditsChanged();
    if (done === null) return;
    if (done.status !== "ok") {
      setError("Could not reach that post just now.");
      return;
    }
    const [post] = done.posts;
    if (!post) {
      setError("Could not find that post. It may be private or removed.");
      return;
    }
    setPosts([post]);
    setSelectedPost(post);
  }

  function isLatest(run: number): () => boolean {
    return () => latestSearch.current === run;
  }

  async function search(term = query, on = platform) {
    const text = term.trim();
    if (text === "" || busy) return;
    const run = latestSearch.current + 1;
    latestSearch.current = run;
    setBusy(true);
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), SLOW_SEARCH_MS);
    setError(null);
    setPosts(null);
    setSelectedPost(null);
    try {
      if (looksLikeUrl(text)) {
        await openLink(text, run);
        return;
      }
      const industry = (
        industryChoice === OTHER_INDUSTRY ? customIndustry : industryChoice
      ).trim();
      const country =
        on === "tiktok"
          ? countryCode(
              countryChoice === OTHER_COUNTRY ? customCountry : countryChoice,
            )
          : "";
      const result = await searchSocial({
        query: text,
        platform: on,
        ...(country ? { country } : {}),
        ...(industry ? { industry } : {}),
      });
      if (result.status !== "started") {
        setError(
          result.status === "unconfigured"
            ? "Search is not available right now."
            : result.message,
        );
        return;
      }
      const done = await waitForDiscovery(result.id, isLatest(run));
      creditsChanged();
      if (done === null) return;
      if (done.status !== "ok") {
        setError(done.message);
        return;
      }
      remember(text, on);
      setPosts(done.posts);
      setSelectedPost(done.posts[0] ?? null);
    } catch {
      setError("The search failed. Try again.");
    } finally {
      clearTimeout(slowTimer);
      if (latestSearch.current === run) {
        setBusy(false);
        setSlow(false);
      }
    }
  }

  function use(choice: ReferenceChoice): void {
    try {
      clearDraft();
      for (const key of [
        "bs:generate-draft",
        "bs:approved-script",
        "bs:own-idea",
        "bs:quick-start",
      ])
        window.sessionStorage.removeItem(key);
      window.localStorage.setItem(
        REFERENCE_KEY,
        JSON.stringify({ ...choice, key: crypto.randomUUID() }),
      );
    } catch {
      setError(
        "This browser could not save your choice. Check its storage settings and try again.",
      );
      return;
    }
    router.push("/dashboard/videos/new" as Route);
  }

  const split = posts ? splitPosts(posts) : null;

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
        className="flex flex-col gap-3"
      >
        <div className="grid gap-3 sm:grid-cols-2 sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
            Industry
            <Select
              value={industryChoice}
              onValueChange={setIndustryChoice}
              options={INDUSTRIES.map((item) => ({ value: item, label: item }))}
            />
          </label>
          {industryChoice === OTHER_INDUSTRY ? (
            <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
              Your industry
              <input
                value={customIndustry}
                onChange={(event) => setCustomIndustry(event.target.value)}
                maxLength={INDUSTRY_MAX}
                placeholder="Pet grooming"
                className={fieldClass}
              />
            </label>
          ) : null}
          {platform === "tiktok" ? (
            <CountryPicker
              choice={countryChoice}
              onChoiceChange={setCountryChoice}
              custom={customCountry}
              onCustomChange={setCustomCountry}
            />
          ) : null}
          <div className="flex flex-col gap-1.5 text-sm font-medium text-ink">
            Platform
            <div
              className="flex rounded-full border border-hairline p-1"
              role="group"
              aria-label="Platform"
            >
              {PLATFORMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPlatform(item.id)}
                  aria-pressed={platform === item.id}
                  className={cn(
                    "h-9 flex-1 cursor-pointer rounded-full text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                    platform === item.id
                      ? "bg-cloud font-medium text-ink"
                      : "text-ink-soft hover:text-ink",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          What to focus on?
          <span className="flex flex-col gap-2 sm:flex-row">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="A topic, or paste a link"
              aria-label="Search trending videos"
              className="h-11 min-w-0 rounded-full sm:flex-1 border border-hairline bg-paper px-4 text-sm text-ink transition-colors placeholder:text-ink-soft focus:border-primary/60 focus:outline-none"
            />
            <PaidButton
              action="discovery_search"
              label="Search"
              busy={busy}
              busyLabel={slow ? "Still searching…" : "Searching…"}
              disabled={query.trim() === ""}
              submit
              onClick={() => undefined}
              className="btn btn-primary btn-md h-11 shrink-0 px-5"
            />
          </span>
        </label>
      </form>
      {busy ? <SearchProgress /> : null}
      {note ? <p className="text-xs text-ink-soft">{note}</p> : null}
      {!posts && !busy && history.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {history.map((past) => (
            <button
              key={`${past.platform}-${past.term}`}
              type="button"
              onClick={() => {
                setQuery(past.term);
                setPlatform(past.platform);
                void search(past.term, past.platform);
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-hairline px-3 text-xs text-ink-soft transition-colors hover:text-ink"
            >
              {past.term}
              <span className="text-ink-soft/70">
                {PLATFORM_NAME[past.platform]}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={clear}
            className="cursor-pointer text-xs text-ink-soft underline-offset-2 hover:text-ink hover:underline"
          >
            Clear
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {posts && split ? (
        <div className="flex min-h-0 flex-col gap-6 lg:flex-row">
          <aside className="order-first w-full shrink-0 lg:order-last lg:w-[380px]">
            {selectedPost ? (
              <ReferencePreview
                key={`${selectedPost.platform}:${selectedPost.videoId}`}
                post={selectedPost}
                onUse={use}
                withTransform={withTransform}
              />
            ) : (
              <p className="rounded-lg border border-hairline py-8 text-center text-sm text-ink-soft">
                No videos found. Try different words.
              </p>
            )}
          </aside>
          <div className="min-w-0 flex-1 space-y-6 lg:overflow-y-auto lg:pr-1">
            <p className="text-xs text-ink-soft">
              {posts.length === 0
                ? null
                : `${posts.length} ${posts.length === 1 ? "video" : "videos"} found. Tap one to watch it.`}
              {plan === "free" ? (
                <>
                  {" "}
                  <Link
                    href="/dashboard/settings/billing"
                    className="font-medium text-primary underline-offset-2 hover:underline"
                  >
                    A paid plan
                  </Link>{" "}
                  shows up to {PRO_RESULTS} per search.
                </>
              ) : null}
            </p>
            <ResultGroup
              title="Human-led videos"
              posts={split.humanLed}
              selectedId={selectedPost?.videoId ?? null}
              onSelect={setSelectedPost}
            />
            <ResultGroup
              title="Product-focused videos"
              note="Grouped by caption keywords"
              posts={split.productFocused}
              selectedId={selectedPost?.videoId ?? null}
              onSelect={setSelectedPost}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** The search's progress while it runs, with roughly how long is left. */
function SearchProgress() {
  const { value, left } = useEstimatedProgress(0, true, TYPICAL_SEARCH_SECONDS);
  return (
    <div className="flex flex-col gap-1.5" data-testid="search-progress">
      <ProgressBar value={value} label="Search progress" />
      <p className="text-xs text-ink-soft" role="status">
        {left}
      </p>
    </div>
  );
}
