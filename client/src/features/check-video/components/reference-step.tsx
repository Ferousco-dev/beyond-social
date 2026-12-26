"use client";

import { useRef, useState, type ReactNode } from "react";

import { PaidButton } from "@/components/billing/paid-button";
import { PlatformLogo } from "@/components/brand/platform-logo";
import { Search } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { creditsChanged } from "@/features/billing/live-balance";
import { PostTile } from "@/features/discover/components/post-tile";
import { searchSocial } from "@/features/discover/search-actions";
import { type DiscoverPost } from "@/features/discover/types";
import { waitForDiscovery } from "@/features/discover/wait-for-discovery";
import { useReference } from "@/features/new-video/use-reference";
import { videoLinkProblem } from "@/features/new-video/video-link";
import { looksLikeUrl } from "@/lib/social-scrape/url";
import { cn } from "@/lib/utils";

import { type AskReference } from "../saved";

const PLATFORMS = [
  { id: "tiktok", name: "TikTok" },
  { id: "instagram", name: "Instagram" },
  { id: "youtube", name: "YouTube" },
] as const;
const TRY = ["House tour", "Condo walkthrough", "Property agent"] as const;
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** Whether what was typed is a link to use, not words to search for. */
function isLink(text: string): boolean {
  return looksLikeUrl(text) || (text.trim() !== "" && videoLinkProblem(text) === null);
}

/**
 * The step between the box and the confirm page: a video to copy, found by
 * link or by searching, or none. Nothing is written until this is answered.
 */
export function ReferenceStep({ onUse, onSkip }: { onUse: (reference: AskReference) => void; onSkip: () => void }): ReactNode {
  const { reference, problem, addLink, clear } = useReference();
  const [text, setText] = useState("");
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]["id"]>("tiktok");
  const [posts, setPosts] = useState<readonly DiscoverPost[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const run = useRef(0);
  const link = isLink(text);
  const shownProblem = wrong ?? problem;

  async function search(): Promise<void> {
    const mine = (run.current += 1);
    setSearching(true);
    setPosts(null);
    try {
      const started = await searchSocial({ query: text, platform });
      if (started.status !== "started") {
        setWrong(started.status === "error" ? started.message : "Search is not available right now. Paste a link instead.");
        return;
      }
      const done = await waitForDiscovery(started.id, () => run.current === mine);
      creditsChanged();
      if (done === null) return;
      if (done.status === "ok") setPosts(done.posts);
      else setWrong(done.message);
    } catch {
      setWrong("The search failed. Try again.");
    } finally {
      if (run.current === mine) setSearching(false);
    }
  }

  function go(): void {
    if (text.trim() === "" || searching) return;
    setWrong(null);
    if (link) setWrong(addLink(text));
    else void search();
  }

  if (reference) {
    return (
      <section aria-label="Reference video" className="flex flex-col items-center gap-5">
        <div className="grid aspect-[9/16] w-full max-w-[calc(56vh*9/16)] place-items-center overflow-hidden rounded-3xl bg-black">
          {reference.src ? (
            <video src={reference.src} controls autoPlay playsInline className="size-full object-contain" />
          ) : reference.embed ? (
            <iframe src={reference.embed} title="Reference video" allow="autoplay; encrypted-media; picture-in-picture" className="size-full border-0" />
          ) : (
            <Spinner className="size-6 text-white" />
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => clear()} className="btn btn-secondary btn-lg">
            Pick another
          </button>
          <PaidButton
            action="video_analysis"
            label="Copy this video"
            onClick={() => onUse({ key: reference.key, url: reference.url, ...(reference.mediaId ? { mediaId: reference.mediaId } : {}) })}
            className="btn btn-primary btn-lg"
          />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="reference-title">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 id="reference-title" className="text-2xl font-semibold tracking-tight text-ink">
          Copy a video you like?
        </h2>
        <button type="button" onClick={onSkip} className="btn btn-secondary btn-md shrink-0">
          Skip
        </button>
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          go();
        }}
        className="rounded-3xl border border-hairline bg-cloud"
      >
        <input
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setWrong(null);
          }}
          autoFocus
          maxLength={2000}
          aria-label="Paste a video link, or search"
          placeholder="Paste a link, or search: house tour"
          className="block h-16 w-full bg-transparent px-5 text-base text-ink placeholder:text-ink-soft focus:outline-none focus-visible:outline-none"
        />
        <div className="flex items-center justify-between gap-3 p-3 pt-0">
          <div role="radiogroup" aria-label="Where to search" className="flex gap-1">
            {PLATFORMS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={platform === item.id}
                aria-label={item.name}
                title={item.name}
                onClick={() => setPlatform(item.id)}
                className={cn("inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-3 text-sm font-medium text-ink transition-colors hover:bg-paper", platform === item.id && "bg-paper", FOCUS)}
              >
                <PlatformLogo platform={item.id} className="size-4" />
                <span className="max-sm:hidden">{item.name}</span>
              </button>
            ))}
          </div>
          {link ? (
            <button type="submit" className="btn btn-primary btn-md">
              Add
            </button>
          ) : (
            <PaidButton action="discovery_search" label="Search" busy={searching} busyLabel="Searching" icon={searching ? <Spinner className="size-4" /> : null} disabled={text.trim().length < 2} submit onClick={() => undefined} className="btn btn-primary btn-md" />
          )}
        </div>
      </form>
      {shownProblem ? (
        <p role="alert" className="mt-3 px-5 text-sm text-destructive">
          {shownProblem}
        </p>
      ) : null}
      {posts === null && !searching ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {TRY.map((words) => (
            <button key={words} type="button" onClick={() => setText(words)} className={cn("inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-hairline px-3.5 text-sm text-ink transition-colors hover:bg-cloud", FOCUS)}>
              <Search className="size-3.5 text-ink-soft" aria-hidden />
              {words}
            </button>
          ))}
        </div>
      ) : null}
      {searching ? (
        <ul role="status" aria-label="Searching" className="mt-6 grid animate-pulse grid-cols-2 gap-4 motion-reduce:animate-none sm:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((tile) => (
            <li key={tile} className="aspect-[9/16] rounded-2xl bg-cloud" />
          ))}
        </ul>
      ) : null}
      {posts?.length === 0 ? <p className="mt-6 px-5 text-sm text-ink">No videos found. Try other words.</p> : null}
      {posts && posts.length > 0 ? (
        <ul aria-label="Videos found" className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {posts.map((post) => (
            <PostTile key={`${post.platform}:${post.videoId}`} post={post} selected={false} onSelect={() => setWrong(addLink(post.url))} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
