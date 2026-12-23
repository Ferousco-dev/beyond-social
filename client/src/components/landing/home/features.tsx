import Link from "next/link";
import { type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { ArrowRight, ArrowUp, Check, ChevronDown, Lightbulb, Music2, Play, SlidersHorizontal, TrendingUp } from "@/components/icons";

import { IPhone, PHOTO, Photo } from "./frames";

/*
 * Features: the four things Beyond Social does. Each card is a crop of the
 * real app at true size, running off the card's edge, so it reads as a screen.
 */

const IDEAS = [
  { src: PHOTO.livingRoom, face: PHOTO.tunde, kind: "Home tour", when: "Mon, 0:30", title: "Walk through the new 3-bed with me", lift: "+31%", platform: "tiktok" },
  { src: PHOTO.talking, face: null, kind: "Tips", when: "Wed, 0:20", title: "3 things buyers forget to ask", lift: "+19%", platform: "instagram" },
  { src: PHOTO.ringLight, face: null, kind: "Q and A", when: "Fri, 0:25", title: "Rent or buy this year? My answer", lift: "+12%", platform: "youtube" },
] as const;

function IdeasArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <div className="bs-crop w-[640px] px-6 pt-5">
        <div className="flex items-center gap-3">
          <span className="text-[19px] font-bold tracking-[-0.02em]">This week&apos;s ideas</span>
          <span className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-medium text-[#3f3f46] shadow-[0_0_0_1px_#e4e4e7]">
            Week of 15 Dec <ChevronDown className="size-3.5" />
          </span>
        </div>
        <div className="mt-3 flex gap-5 border-b border-[#efeff1] text-[13px] font-medium">
          <span className="border-b-2 border-[#18181b] pb-2">For you</span>
          <span className="pb-2 text-[#71717a]">Trending</span>
          <span className="pb-2 text-[#71717a]">Saved 4</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3.5">
          {IDEAS.map((idea) => (
            <div key={idea.title} className="overflow-hidden rounded-[12px] shadow-[0_0_0_1px_#ececef,0_4px_12px_-6px_rgb(0_0_0/0.12)]">
              <span className="relative block">
                <Photo src={idea.src} sizes="220px" className="aspect-[16/10] w-full" />
                {idea.face ? (
                  <span className="absolute bottom-2 right-2 block size-11 overflow-hidden rounded-full shadow-[0_0_0_2px_#fff]">
                    <Photo src={idea.face} sizes="44px" className="!absolute inset-0" />
                  </span>
                ) : null}
                <span className="absolute left-2 top-2 rounded-[6px] bg-white px-1.5 py-0.5 text-[11px] font-semibold">{idea.kind}</span>
                <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-white">
                  <PlatformLogo platform={idea.platform} className="size-3.5" />
                </span>
              </span>
              <span className="block p-3">
                <span className="block text-[13.5px] font-semibold leading-snug">{idea.title}</span>
                <span className="mt-1.5 flex items-center text-[12px] text-[#71717a]">
                  {idea.when}
                  <span className="ml-auto inline-flex items-center gap-0.5 font-semibold text-[#15803d]">
                    <TrendingUp className="size-3.5" /> {idea.lift}
                  </span>
                </span>
                <span className="mt-2.5 flex justify-center rounded-full bg-[#0066ff] py-1.5 text-[12.5px] font-semibold text-white">Make video</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function OnePressArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <div className="bs-crop !top-[72px] !h-auto w-[250px] p-4 max-[560px]:!top-[48px] max-[560px]:w-[156px] max-[560px]:p-3">
        <span className="text-[12.5px] font-semibold text-[#71717a]">New video</span>
        <p className="mt-2 text-[15px] leading-snug">Three things to check before you buy your first home</p>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[12px] font-medium text-[#3f3f46]">
          <span className="rounded-full bg-[#f4f4f5] px-2.5 py-1">Vertical</span>
          <span className="rounded-full bg-[#f4f4f5] px-2.5 py-1">20 seconds</span>
          <span className="rounded-full bg-[#f4f4f5] px-2.5 py-1">Warm voice</span>
        </div>
        <span className="mt-4 flex items-center justify-center gap-1.5 rounded-full bg-[#0066ff] py-2 text-[13px] font-semibold text-white">
          Make video <ArrowUp className="size-3.5 rotate-90" />
        </span>
      </div>
      <IPhone full className="press !left-auto !right-[6%] !top-[40px] ![transform:none]">
        <Photo src={PHOTO.talking} sizes="(max-width: 560px) 420px, 440px" className="!absolute inset-0" imgClassName="object-[50%_30%]" />
        <span className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgb(0_0_0/0.45)_100%)]" />
        <span className="absolute inset-x-6 top-[52%] text-center text-[34px] font-black uppercase leading-[1.15] text-white [text-shadow:0_2px_10px_rgb(0_0_0/0.5)]">
          3 checks before you <span className="rounded-[8px] bg-[#ffd84d] px-2 text-[#111]">buy</span> a home
        </span>
      </IPhone>
    </div>
  );
}

function EditArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <div className="bs-crop flex w-[600px]">
        <div className="relative w-[200px] shrink-0 bg-[#f4f4f5]">
          <span className="absolute left-1/2 top-6 block h-[300px] w-[170px] -translate-x-1/2 overflow-hidden rounded-[10px] bg-black">
            <Photo src={PHOTO.ringLight} sizes="170px" className="!absolute inset-0" />
          </span>
          <span className="absolute inset-x-0 top-[300px] flex justify-center">
            <span className="grid size-8 place-items-center rounded-full bg-white shadow-[0_2px_8px_rgb(0_0_0/0.15)]">
              <Play className="size-3.5 translate-x-px" />
            </span>
          </span>
        </div>
        <div className="flex w-[330px] flex-col border-l border-[#efeff1] p-4">
          <div className="flex gap-1 text-[13px] font-medium">
            <span className="flex items-center gap-1.5 rounded-full bg-[#f4f4f5] px-3 py-1.5">
              <Lightbulb className="size-3.5" /> Chat
            </span>
            <span className="flex items-center gap-1.5 px-3 py-1.5 text-[#71717a]">
              <SlidersHorizontal className="size-3.5" /> Editor
            </span>
          </div>
          <div className="mt-4 flex flex-col gap-2.5">
            <span className="self-end rounded-[16px] rounded-br-[5px] bg-[#0066ff] px-3.5 py-2 text-[13.5px] text-white">Make the music calmer</span>
            <span className="self-start rounded-[16px] rounded-bl-[5px] bg-[#f4f4f5] px-3.5 py-2 text-[13.5px]">Done. Soft piano now, and the cuts are a little slower.</span>
            <span className="flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 shadow-[0_0_0_1px_#ececef]">
              <span className="grid size-8 place-items-center rounded-full bg-[#f2f7ff] text-[#0066ff]">
                <Music2 className="size-4" />
              </span>
              <span className="flex-1 text-[13px] font-medium">
                Quiet Rooms, piano
                <span className="block text-[11.5px] font-normal text-[#71717a]">Was Sunny Days</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#e9f8ef] px-2 py-0.5 text-[11.5px] font-semibold text-[#15803d]">
                <Check className="size-3" /> Applied
              </span>
            </span>
          </div>
          <span className="mt-4 flex items-center rounded-full bg-[#f4f4f5] py-1.5 pl-4 pr-1.5 text-[13px] text-[#71717a]">
            <span className="flex-1">Ask for an edit</span>
            <span className="grid size-7 place-items-center rounded-full bg-[#0066ff] text-white">
              <ArrowUp className="size-3.5" />
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

const VIEWS = [3.1, 4.0, 3.6, 5.2, 6.4, 7.1, 9.8] as const;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function chartPath(width: number, height: number, close: boolean): string {
  const top = Math.max(...VIEWS);
  const points = VIEWS.map((value, i) => `${((i / (VIEWS.length - 1)) * width).toFixed(1)},${(height - (value / top) * (height - 8)).toFixed(1)}`);
  return `M${points.join(" L")}${close ? ` L${width},${height} L0,${height} Z` : ""}`;
}

const STATS = [
  { label: "Views", value: "12.4K", lift: "+28%" },
  { label: "Likes", value: "1,180", lift: "+19%" },
  { label: "Shares", value: "214", lift: "+9%" },
] as const;

function ResultsArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <div className="bs-crop w-[620px] px-6 pt-5">
        <div className="flex items-center gap-3">
          <span className="text-[19px] font-bold tracking-[-0.02em]">Results</span>
          <span className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-medium text-[#3f3f46] shadow-[0_0_0_1px_#e4e4e7]">
            Last 7 days <ChevronDown className="size-3.5" />
          </span>
          <span className="ml-2 flex items-center gap-2">
            {(["tiktok", "instagram", "youtube"] as const).map((platform) => (
              <PlatformLogo key={platform} platform={platform} className="size-4" />
            ))}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {STATS.map((stat) => (
            <div key={stat.label} className="rounded-[12px] p-3 shadow-[0_0_0_1px_#ececef]">
              <span className="text-[12px] text-[#71717a]">{stat.label}</span>
              <span className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-[22px] font-bold tracking-[-0.02em]">{stat.value}</span>
                <span className="text-[12px] font-semibold text-[#15803d]">{stat.lift}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-[12px] p-3 shadow-[0_0_0_1px_#ececef]">
          <svg viewBox="0 0 540 110" className="h-[110px] w-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id="bs-ft-views" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#0066ff" stopOpacity="0.22" />
                <stop offset="1" stopColor="#0066ff" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={chartPath(540, 110, true)} fill="url(#bs-ft-views)" />
            <path d={chartPath(540, 110, false)} fill="none" stroke="#0066ff" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="mt-1 flex justify-between text-[11px] text-[#a1a1aa]">
            {DAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

interface Feature {
  readonly title: string;
  readonly body: string;
  readonly art: ReactNode;
}

const FEATURES: readonly Feature[] = [
  { title: "Ideas made for your business", body: "Every week you get a fresh list of video ideas, each with a hook, a script and a length. They come from your own best videos and from what people in your field are watching now, so you never start from a blank page.", art: <IdeasArt /> },
  { title: "A real video in one press", body: "Type one sentence or add a photo. You get a finished video with a person on screen, a natural voice, captions and music. Use your own face and voice, so it looks and sounds like you.", art: <OnePressArt /> },
  { title: "Edit by asking", body: "Want a different scene, new captions or calmer music? Type it the way you would tell an editor, and it is done. It remembers what you change, so the next video starts closer to your style.", art: <EditArt /> },
  { title: "Post and see what worked", body: "Schedule each video to TikTok, Instagram and YouTube from one screen. After it posts, see the views, likes and shares side by side, and make more of what your viewers watch.", art: <ResultsArt /> },
];

export function HomeFeatures(): ReactNode {
  return (
    <section id="features" aria-labelledby="features-title" className="bs-section">
      <header className="bs-split-head">
        <div>
          <span className="bs-tag">Features</span>
          <h2 id="features-title" className="bs-title">
            Everything a short video
            <br />
            needs, in one place.
          </h2>
        </div>
        <p className="bs-sub">From the first idea to the numbers after it posts.</p>
      </header>

      <div className="bs-ft-grid">
        {FEATURES.map((feature) => (
          <article key={feature.title} className="bs-ft-card bs-span-6">
            {feature.art}
            <div className="bs-ft-copy">
              <h3 className="bs-ft-title">{feature.title}</h3>
              <p className="bs-ft-line">{feature.body}</p>
            </div>
          </article>
        ))}
        <article className="bs-span-12 flex flex-col justify-between gap-7 rounded-[26px] bg-[#011a57] p-7 text-white lg:flex-row lg:items-center sm:p-10">
          <div>
            <p className="max-w-[26ch] text-2xl font-bold leading-snug tracking-[-0.025em] sm:text-[1.9rem]">
              Made for people who sell with their face: property agents, coaches and shop owners.
            </p>
            <p className="mt-3 max-w-[46ch] text-[15.5px] font-medium leading-relaxed text-white/75">
              Make your first video today. It is free to try, with no card, and you see the cost before anything starts.
            </p>
          </div>
          <div className="home-btn-pair shrink-0">
            <Link href="/signup" className="home-btn-white">
              Make my first video <ArrowRight className="size-4" strokeWidth={2.2} />
            </Link>
            <Link href="/pricing" className="home-btn-glass">
              See pricing
            </Link>
          </div>
        </article>
      </div>
    </section>
  );
}
