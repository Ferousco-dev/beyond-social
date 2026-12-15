import Link from "next/link";
import { type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Music2,
  Pencil,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from "@/components/icons";
import { cn } from "@/lib/utils";

import { AppRail, Desk, IPhone, Monogram, PHOTO, Photo } from "./frames";

/*
 * Features, laid out like Lumo's: a 12-column grid of soft cards (7/5, 4/4/4,
 * 7/5). Each card holds a real screen of the app, laid out at true size and
 * cropped by the card, for a different kind of small business.
 */

const IDEAS = [
  { src: PHOTO.salad, kind: "Recipe", day: "Mon", length: "0:25", title: "Our best seller, made in 25 seconds", lift: "+31%", platform: "tiktok" },
  { src: PHOTO.latte, kind: "Behind the scenes", day: "Wed", length: "0:18", title: "Latte art before the 8 am rush", lift: "+19%", platform: "instagram" },
  { src: PHOTO.bakery, kind: "Offer", day: "Fri", length: "0:20", title: "Fresh bread, half price after 6 pm", lift: "+12%", platform: "youtube" },
] as const;

function IdeasArt(): ReactNode {
  return (
    <div className="bs-ft-art bs-sky" aria-hidden>
      <Desk url="ideas">
        <AppRail active="ideas" initials="AK" tone="green" />
        <main className="flex-1 px-8 pt-6">
          <div className="flex items-center gap-3">
            <h4 className="text-[24px] font-bold tracking-[-0.025em]">Ideas for Ada&apos;s Kitchen</h4>
            <span className="flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[13px] font-medium text-[#3f3f46] shadow-[0_0_0_1px_#e4e4e7]">
              Week of 15 Dec <ChevronDown className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-[14px] text-[#71717a]">From your last 18 videos and what restaurants are posting now.</p>
          <div className="mt-4 flex gap-5 border-b border-[#efeff1] text-[14px] font-medium">
            <span className="border-b-2 border-[#18181b] pb-2">For you</span>
            <span className="pb-2 text-[#71717a]">Trending</span>
            <span className="pb-2 text-[#71717a]">Saved 4</span>
          </div>
          <div className="mt-4 grid grid-cols-[210px_210px_210px_210px] gap-4">
            {IDEAS.map((idea) => (
              <div key={idea.title} className="overflow-hidden rounded-[14px] bg-white shadow-[0_0_0_1px_#ececef,0_4px_12px_-6px_rgb(0_0_0/0.12)]">
                <span className="relative block">
                  <Photo src={idea.src} sizes="240px" className="aspect-[4/3] w-full" />
                  <span className="absolute left-2 top-2 rounded-[6px] bg-white px-1.5 py-0.5 text-[11.5px] font-semibold">{idea.kind}</span>
                  <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-white">
                    <PlatformLogo platform={idea.platform} className="size-3.5" />
                  </span>
                </span>
                <span className="block p-3">
                  <span className="block text-[14.5px] font-semibold leading-snug">{idea.title}</span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[#71717a]">
                    {idea.day}, {idea.length}
                    <span className="ml-auto inline-flex items-center gap-0.5 font-semibold text-[#15803d]">
                      <TrendingUp className="size-3.5" /> {idea.lift}
                    </span>
                  </span>
                  <span className="mt-3 flex items-center justify-center rounded-[8px] bg-[#0066ff] py-1.5 text-[13px] font-semibold text-white">
                    Make video
                  </span>
                </span>
              </div>
            ))}
            <div className="flex flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#d4d4d8] text-[14px] font-medium text-[#71717a]">
              <span className="grid size-9 place-items-center rounded-full bg-[#f4f4f5]">
                <Plus className="size-4" />
              </span>
              Write your own
            </div>
          </div>
        </main>
      </Desk>
    </div>
  );
}

const TRENDS = [
  { src: PHOTO.ringLight, views: "1.2M", handle: "@nailsbyzee", initials: "", avatar: PHOTO.amara, platform: "tiktok" },
  { src: PHOTO.salon, views: "860K", handle: "@curlhouse", initials: "CH", avatar: null, platform: "instagram" },
  { src: PHOTO.boutique, views: "2.4M", handle: "@threadandco", initials: "TC", avatar: null, platform: "tiktok" },
  { src: PHOTO.trainer, views: "410K", handle: "@coachtunde", initials: "", avatar: PHOTO.tunde, platform: "youtube" },
] as const;

function TrendingArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <Desk url="trends" className="narrow">
        <AppRail active="trends" initials="GL" />
        <main className="flex-1 px-7 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-[300px] items-center gap-2 rounded-[10px] bg-[#f4f4f5] px-3 text-[14px]">
              <Search className="size-4 text-[#71717a]" /> behind the scenes
            </span>
            <span className="flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium shadow-[0_0_0_1px_#e4e4e7]">
              <SlidersHorizontal className="size-3.5" /> This week
            </span>
          </div>
          <div className="mt-3 flex gap-2 text-[12.5px] font-medium">
            <span className="rounded-full bg-[#18181b] px-3 py-1 text-white">All</span>
            {(["tiktok", "instagram", "youtube"] as const).map((platform) => (
              <span key={platform} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 shadow-[0_0_0_1px_#e4e4e7]">
                <PlatformLogo platform={platform} className="size-3.5" />
                {platform === "tiktok" ? "TikTok" : platform === "instagram" ? "Instagram" : "YouTube"}
              </span>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-[140px_140px_140px_140px] gap-3">
            {TRENDS.map((item) => (
              <div key={item.handle}>
                <span className="relative block h-[249px] overflow-hidden rounded-[10px]">
                  <Photo src={item.src} sizes="170px" className="!absolute inset-0" />
                  <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-white">
                    <PlatformLogo platform={item.platform} className="size-3.5" />
                  </span>
                  <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/70 to-transparent px-2 pb-2 pt-8 text-[12.5px] font-semibold text-white">
                    <Play className="size-3 fill-current" /> {item.views}
                  </span>
                </span>
                <span className="mt-2 flex items-center gap-1.5 text-[12px] text-[#3f3f46]">
                  {item.avatar ? (
                    <Photo src={item.avatar} sizes="40px" className="size-5 rounded-full" />
                  ) : (
                    <Monogram name={item.initials} className="size-5 text-[8px]" />
                  )}
                  {item.handle}
                </span>
              </div>
            ))}
          </div>
        </main>
      </Desk>
    </div>
  );
}

function EditArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <div className="bs-float">
        <div className="flex items-center gap-3 border-b border-[#efeff1] p-3.5">
          <Photo src={PHOTO.candle} sizes="60px" className="h-[60px] w-[34px] rounded-[6px]" />
          <span className="flex flex-col">
            <b className="text-[15px] font-semibold">Autumn candles</b>
            <small className="text-[12.5px] text-[#a1a1aa]">Saved just now</small>
          </span>
          <span className="ml-auto flex gap-1 rounded-[9px] bg-[#f4f4f5] p-[3px] text-[12.5px]">
            <span className="flex items-center gap-1 rounded-[7px] bg-white px-2 py-1 font-semibold shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
              <Lightbulb className="size-3.5 text-[#0066ff]" /> Chat
            </span>
            <span className="px-2 py-1 text-[#71717a]">Editor</span>
          </span>
        </div>
        <div className="flex flex-col gap-2.5 p-3.5 text-[14px] leading-[1.45]">
          <p className="ml-auto max-w-[82%] rounded-[14px] rounded-br-[4px] bg-[#0066ff] px-3 py-2 text-white">Swap the music for something calmer</p>
          <p className="max-w-[90%] rounded-[14px] rounded-bl-[4px] bg-[#f4f4f5] px-3 py-2 text-[#27272a]">
            Done. Soft piano now, and the cuts are a little slower.
          </p>
          <div className="flex items-center gap-2.5 rounded-[12px] p-2.5 shadow-[0_0_0_1px_#ececef]">
            <span className="grid size-8 place-items-center rounded-[8px] bg-[#eef4ff] text-[#0066ff]">
              <Music2 className="size-4" />
            </span>
            <span className="flex flex-col text-[13px]">
              <b className="font-semibold">Quiet Rooms, piano</b>
              <small className="text-[12px] text-[#71717a]">Was Sunny Days</small>
            </span>
            <span className="ml-auto flex items-center gap-1 rounded-full bg-[#e9f8ef] px-2 py-0.5 text-[12px] font-semibold text-[#15803d]">
              <Check className="size-3" strokeWidth={3} /> Applied
            </span>
          </div>
          <span className="flex items-center rounded-[10px] px-3 py-2 text-[#a1a1aa] shadow-[0_0_0_1px_#e4e4e7]">
            Ask for an edit
            <span className="ml-auto grid size-6 place-items-center rounded-[7px] bg-[#0066ff] text-white">
              <ArrowUp className="size-3.5" />
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

const CAPTION_STYLES = [
  { name: "Bold", sample: "font-black uppercase", on: true },
  { name: "Pop", sample: "font-extrabold text-[#e11d48]", on: false },
  { name: "Clean", sample: "font-medium", on: false },
];

function CaptionsArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <IPhone full className="!left-[42%]">
        <Photo src={PHOTO.talking} sizes="(max-width: 560px) 420px, 440px" className="!absolute inset-0" imgClassName="object-[50%_30%]" />
        <span className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgb(0_0_0/0.45)_100%)]" />
        <span className="absolute inset-x-5 top-[50%] text-center text-[32px] font-black uppercase leading-[1.15] [text-shadow:0_2px_10px_rgb(0_0_0/0.5)]">
          This is the
          <br />
          <span className="rounded-[8px] bg-[#ffd84d] px-2 text-[#111]">secret</span> to it
        </span>
      </IPhone>
      <div className="bs-pop right-3 top-10 w-[136px] p-2.5">
        <p className="text-[11.5px] font-semibold text-[#71717a]">Caption style</p>
        <ul className="mt-1.5 flex flex-col gap-1">
          {CAPTION_STYLES.map((style) => (
            <li
              key={style.name}
              className={cn(
                "flex items-center justify-between rounded-[8px] px-2 py-1 text-[12px]",
                style.on ? "bg-[#18181b] text-white" : "bg-[#f4f4f5] text-[#3f3f46]",
              )}
            >
              <span className={style.sample}>Aa</span>
              {style.name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const LEARN = [
  { icon: Check, label: "Hooks under 2 seconds", note: "You kept 9 of 10", tone: "bg-[#e9f8ef] text-[#15803d]" },
  { icon: Pencil, label: "Warm music, slower cuts", note: "You changed 4 videos this way", tone: "bg-[#eef4ff] text-[#0066ff]" },
  { icon: Trash2, label: "No text-only intros", note: "You deleted 3", tone: "bg-[#fdecec] text-[#dc2626]" },
];

function LearnArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <div className="bs-float p-4">
        <div className="flex items-center justify-between">
          <b className="text-[16px] font-semibold">Your style</b>
          <span className="text-[12.5px] text-[#a1a1aa]">From 23 edits</span>
        </div>
        <ul className="mt-3 flex flex-col">
          {LEARN.map(({ icon: RowIcon, label, note, tone }) => (
            <li key={label} className="flex items-center gap-3 border-b border-[#f1f1f3] py-2.5">
              <span className={cn("grid size-8 place-items-center rounded-full", tone)}>
                <RowIcon className="size-4" />
              </span>
              <span className="flex flex-col">
                <span className="text-[14px] font-medium">{label}</span>
                <span className="text-[12.5px] text-[#71717a]">{note}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center text-[14px]">
          Use this for new videos
          <span className="ml-auto flex h-[22px] w-[38px] items-center justify-end rounded-full bg-[#34c759] p-[2px]">
            <span className="size-[18px] rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)]" />
          </span>
        </div>
      </div>
    </div>
  );
}

const WEEK = [
  { day: "Mon", date: 15, post: { src: PHOTO.serumStone, time: "9:00 am", title: "3 ways to use it", platform: "tiktok" } },
  { day: "Tue", date: 16, post: null },
  { day: "Wed", date: 17, post: { src: PHOTO.packing, time: "12:30 pm", title: "Packing day", platform: "instagram" } },
  { day: "Thu", date: 18, post: { src: PHOTO.serumDropper, time: "6:30 pm", title: "Why vitamin C?", platform: "youtube" } },
  { day: "Fri", date: 19, post: { src: PHOTO.serumFlatlay, time: "6:30 pm", title: "Your questions", platform: "tiktok" } },
  { day: "Sat", date: 20, post: null },
  { day: "Sun", date: 21, post: { src: PHOTO.founder, time: "11:00 am", title: "Meet Amara", platform: "instagram" } },
] as const;

function PlanArt(): ReactNode {
  return (
    <div className="bs-ft-art bs-sky" style={{ backgroundPosition: "right 65%" }} aria-hidden>
      <Desk url="calendar">
        <AppRail active="calendar" initials="GL" />
        <main className="flex-1 px-8 pt-6">
          <div className="flex items-center gap-3">
            <h4 className="text-[24px] font-bold tracking-[-0.025em]">15 to 21 December</h4>
            <span className="flex text-[#71717a]">
              <ChevronLeft className="size-5" />
              <ChevronRight className="size-5" />
            </span>
            <span className="ml-3 rounded-[8px] px-2.5 py-1 text-[13px] font-medium shadow-[0_0_0_1px_#e4e4e7]">Today</span>
            <span className="text-[13px] text-[#71717a]">5 posts queued</span>
          </div>
          <div className="mt-5 grid grid-cols-[repeat(7,128px)] gap-2.5">
            {WEEK.map((slot) => (
              <div key={slot.day} className="flex flex-col gap-2">
                <span className="flex items-center gap-1.5 text-[13px] text-[#71717a]">
                  {slot.day}
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full text-[12.5px] font-semibold",
                      slot.date === 16 ? "bg-[#0066ff] text-white" : "text-[#18181b]",
                    )}
                  >
                    {slot.date}
                  </span>
                </span>
                {slot.post ? (
                  <div className="overflow-hidden rounded-[10px] bg-white shadow-[0_0_0_1px_#ececef,0_4px_10px_-6px_rgb(0_0_0/0.15)]">
                    <span className="relative block">
                      <Photo src={slot.post.src} sizes="150px" className="h-[150px] w-full" />
                      <span className="absolute left-1.5 top-1.5 grid size-[22px] place-items-center rounded-full bg-white">
                        <PlatformLogo platform={slot.post.platform} className="size-3" />
                      </span>
                    </span>
                    <span className="block px-2 py-1.5">
                      <span className="block text-[12px] font-semibold tabular-nums text-[#0066ff]">{slot.post.time}</span>
                      <span className="block truncate text-[12.5px] font-medium">{slot.post.title}</span>
                    </span>
                  </div>
                ) : (
                  <span className="flex h-[196px] items-center justify-center rounded-[10px] border border-dashed border-[#d4d4d8] text-[12.5px] text-[#a1a1aa]">
                    <Plus className="mr-1 size-3.5" /> Add
                  </span>
                )}
              </div>
            ))}
          </div>
        </main>
      </Desk>
    </div>
  );
}

const STATS = [
  { label: "Views", value: "48.2K", lift: "32%" },
  { label: "Likes", value: "3,140", lift: "18%" },
  { label: "New followers", value: "286", lift: "41%" },
];

const BEST = [
  { src: PHOTO.livingRoom, title: "Tour: 3-bed flat with a view", views: "18.6K", platform: "tiktok" },
  { src: PHOTO.house, title: "Just listed in Lekki", views: "12.4K", platform: "instagram" },
  { src: PHOTO.kitchen, title: "Kitchen before and after", views: "9.8K", platform: "youtube" },
] as const;

function ResultsArt(): ReactNode {
  return (
    <div className="bs-ft-art" aria-hidden>
      <Desk url="results" className="narrow">
        <AppRail active="results" initials="KC" tone="ink" />
        <main className="flex-1 px-7 pt-5">
          <div className="flex items-center">
            <h4 className="text-[22px] font-bold tracking-[-0.02em]">Results</h4>
            <span className="ml-3 flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[13px] font-medium shadow-[0_0_0_1px_#e4e4e7]">
              Last 28 days <ChevronDown className="size-3.5" />
            </span>
          </div>
          <div className="mt-4 grid w-[620px] grid-cols-3 gap-3">
            {STATS.map((stat) => (
              <div key={stat.label} className="rounded-[12px] p-3 shadow-[0_0_0_1px_#ececef]">
                <span className="text-[12.5px] text-[#71717a]">{stat.label}</span>
                <span className="mt-0.5 flex items-baseline gap-2">
                  <b className="text-[22px] font-bold tabular-nums tracking-[-0.02em]">{stat.value}</b>
                  <span className="inline-flex items-center text-[12px] font-semibold text-[#15803d]">
                    <ArrowUp className="size-3" /> {stat.lift}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <p className="mt-5 text-[13px] font-semibold">Top videos</p>
          <ul className="mt-2 flex w-[620px] flex-col gap-2">
            {BEST.map((video, index) => (
              <li key={video.title} className="flex items-center gap-3 text-[13.5px]">
                <span className="w-3 text-[12.5px] text-[#a1a1aa]">{index + 1}</span>
                <Photo src={video.src} sizes="60px" className="h-[52px] w-[40px] rounded-[7px]" />
                <span className="font-medium">{video.title}</span>
                <PlatformLogo platform={video.platform} className="size-4" />
                <span className="ml-auto tabular-nums text-[#3f3f46]">{video.views} views</span>
              </li>
            ))}
          </ul>
        </main>
      </Desk>
    </div>
  );
}

interface Feature {
  readonly title: string;
  readonly body: string;
  readonly art: ReactNode;
  readonly span: "bs-span-7" | "bs-span-5" | "bs-span-4";
}

const FEATURES: readonly Feature[] = [
  { title: "Ideas made for your business", body: "A fresh plan every week, from your past videos and what is working now.", art: <IdeasArt />, span: "bs-span-7" },
  { title: "Find what is trending", body: "Search TikTok, Instagram and YouTube Shorts, then start from any video.", art: <TrendingArt />, span: "bs-span-5" },
  { title: "Edit by asking", body: "Change a line, a scene or the music by typing what you want.", art: <EditArt />, span: "bs-span-4" },
  { title: "Captions that keep people watching", body: "Word-by-word captions, timed to the voice, in your colours.", art: <CaptionsArt />, span: "bs-span-4" },
  { title: "Learns your style", body: "What you keep, change or delete shapes the next video.", art: <LearnArt />, span: "bs-span-4" },
  { title: "Plan a week in one sitting", body: "Queue posts for every platform, each in the right format and time.", art: <PlanArt />, span: "bs-span-7" },
  { title: "See what worked", body: "Views, likes and shares in one place, so you know what to make more of.", art: <ResultsArt />, span: "bs-span-5" },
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
          <article key={feature.title} className={cn("bs-ft-card", feature.span)}>
            {feature.art}
            <div className="bs-ft-copy">
              <h3 className="bs-ft-title">{feature.title}</h3>
              <p className="bs-ft-line">{feature.body}</p>
            </div>
          </article>
        ))}
        <article className="bs-span-12 flex flex-col justify-between gap-6 rounded-[26px] bg-[#011a57] p-7 text-white sm:flex-row sm:items-center sm:p-9">
          <p className="max-w-[28ch] text-2xl font-bold leading-snug tracking-[-0.025em] sm:text-[1.7rem]">
            Made for shops, coaches, property agents and anyone who sells with video.
          </p>
          <Link href="/signup" className="home-btn-white shrink-0 self-start sm:self-auto">
            Try it free
          </Link>
        </article>
      </div>
    </section>
  );
}
