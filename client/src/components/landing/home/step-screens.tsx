import { type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import {
  ArrowLeft,
  ArrowUp,
  Bell,
  Bookmark,
  CalendarClock,
  Check,
  ChevronDown,
  Download,
  Heart,
  Lightbulb,
  MessageCircle,
  Music2,
  Play,
  Plus,
  Redo2,
  Search,
  Share2,
  SlidersHorizontal,
  TrendingUp,
  Undo2,
} from "@/components/icons";
import { cn } from "@/lib/utils";

import { AppRail, Desk, IPhone, Monogram, PHOTO, Photo, Toast } from "./frames";

/*
 * The five "how it works" pictures follow one shop, Glow Lab, from idea to
 * posted video. Each is a real iPhone or Safari window on the pixel-cloud sky,
 * laid out at true size and cropped by the tile edge.
 */

const IDEAS = [
  { src: PHOTO.serumStone, kind: "Tutorial", length: "0:30", title: "3 ways to use our vitamin C serum", reach: "4.2K", lift: "+24%", platform: "tiktok" },
  { src: PHOTO.packing, kind: "Behind the scenes", length: "0:20", title: "Packing 120 orders before Friday", reach: "3.1K", lift: "+18%", platform: "instagram" },
  { src: PHOTO.serumFlatlay, kind: "Question", length: "0:25", title: "Can I use it with retinol?", reach: "2.6K", lift: "+11%", platform: "youtube" },
] as const;

function IdeasPhone(): ReactNode {
  return (
    <IPhone>
      <div className="mt-1 flex items-center justify-between">
        <span className="flex items-center gap-2 text-[15px] font-semibold">
          <Monogram name="GL" className="size-[30px] text-[12px]" />
          Glow Lab
          <ChevronDown className="size-4 text-[#8a8a93]" />
        </span>
        <span className="relative grid size-9 place-items-center rounded-full bg-white shadow-[0_0_0_1px_#e6e6eb]">
          <Bell className="size-[18px]" />
          <span className="absolute right-[7px] top-[7px] size-[8px] rounded-full bg-[#ff3b30] ring-2 ring-white" />
        </span>
      </div>
      <h4 className="mt-5 text-[34px] font-bold leading-none tracking-[-0.03em]">Ideas</h4>
      <p className="mt-1.5 text-[15px] text-[#6b6b73]">Week of 15 Dec, from your last 12 videos</p>
      <div className="mt-4 grid grid-cols-3 rounded-[10px] bg-[#e7e7ec] p-[2px] text-center text-[13px] font-semibold">
        <span className="rounded-[8px] bg-white py-[6px] shadow-[0_1px_3px_rgb(0_0_0/0.12)]">For you</span>
        <span className="py-[6px] text-[#55555d]">Trending</span>
        <span className="py-[6px] text-[#55555d]">Saved</span>
      </div>
      <ul className="mt-4 flex flex-col gap-2.5">
        {IDEAS.map((idea, index) => (
          <li
            key={idea.title}
            className={cn(
              "flex gap-3 rounded-[18px] bg-white p-2.5 shadow-[0_0_0_1px_#e8e8ed,0_2px_6px_-2px_rgb(0_0_0/0.06)]",
              index === 0 && "shadow-[0_0_0_2px_#0066ff]",
            )}
          >
            <span className="relative">
              <Photo src={idea.src} className="h-[104px] w-[70px] rounded-[10px]" />
              <span className="absolute bottom-1.5 left-1.5 rounded-[5px] bg-black/60 px-1 text-[11px] font-semibold tabular-nums text-white">
                {idea.length}
              </span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col py-0.5">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[#6b6b73]">
                {idea.kind}
                <PlatformLogo platform={idea.platform} className="ml-auto size-[15px]" />
              </span>
              <span className="mt-1 text-[16px] font-semibold leading-[1.25] tracking-[-0.01em]">{idea.title}</span>
              <span className="mt-auto flex items-center gap-1.5 text-[12.5px] text-[#6b6b73]">
                Likely {idea.reach} views
                <span className="inline-flex items-center gap-0.5 font-semibold text-[#15803d]">
                  <TrendingUp className="size-3.5" /> {idea.lift}
                </span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </IPhone>
  );
}

function Picked(): ReactNode {
  return (
    <span className="absolute right-2 top-2 grid size-[22px] place-items-center rounded-full bg-[#0066ff] text-white ring-2 ring-white">
      <Check className="size-3" strokeWidth={3} />
    </span>
  );
}

const WAVE = [6, 12, 20, 14, 28, 18, 34, 22, 12, 26, 30, 16, 22, 10, 18, 26, 14, 8];

function ChooseWindow(): ReactNode {
  return (
    <Desk url="new">
      <AppRail active="videos" initials="GL" />
      <main className="flex-1 px-7 pt-5">
        <p className="text-[13px] text-[#8a8a93]">Videos / New video</p>
        <div className="mt-3 flex items-center gap-2 text-[12.5px] font-semibold">
          <span className="flex items-center gap-1.5 rounded-full bg-[#e9f8ef] px-2.5 py-1 text-[#15803d]">
            <Check className="size-3.5" strokeWidth={2.6} /> Idea
          </span>
          <span className="rounded-full bg-[#18181b] px-2.5 py-1 text-white">2 Who and what</span>
          <span className="rounded-full bg-[#f2f2f5] px-2.5 py-1 text-[#71717a]">3 Script</span>
        </div>
        <h4 className="mt-4 text-[26px] font-bold tracking-[-0.025em]">Who is in it?</h4>
        <p className="mt-0.5 text-[14px] text-[#71717a]">Pick once. We keep them for your next videos.</p>
        <div className="mt-4 grid grid-cols-[150px_150px_150px] gap-3.5">
          <div className="relative overflow-hidden rounded-[12px] bg-white shadow-[0_0_0_2px_#0066ff]">
            <Photo src={PHOTO.founderThree} className="aspect-square w-full" imgClassName="object-[50%_30%]" />
            <Picked />
            <span className="block px-2.5 py-2">
              <b className="block text-[14px] font-semibold">Amara</b>
              <small className="text-[12px] text-[#71717a]">Face saved</small>
            </span>
          </div>
          <div className="relative overflow-hidden rounded-[12px] bg-white shadow-[0_0_0_2px_#0066ff]">
            <span className="flex aspect-square w-full flex-col items-center justify-center gap-3 bg-[#f4f6fb]">
              <span className="flex h-10 items-center gap-[3px]">
                {WAVE.map((height, index) => (
                  <span key={index} className={cn("w-[3px] rounded-full", index < 9 ? "bg-[#0066ff]" : "bg-[#b9c8e6]")} style={{ height }} />
                ))}
              </span>
              <span className="flex items-center gap-2 text-[12px] font-semibold tabular-nums text-[#3f3f46]">
                <span className="grid size-7 place-items-center rounded-full bg-[#18181b] text-white">
                  <Play className="size-3 fill-current" />
                </span>
                0:21 / 0:42
              </span>
            </span>
            <Picked />
            <span className="block px-2.5 py-2">
              <b className="block text-[14px] font-semibold">Amara&apos;s voice</b>
              <small className="text-[12px] text-[#71717a]">Recorded 3 Dec</small>
            </span>
          </div>
          <div className="relative overflow-hidden rounded-[12px] bg-white shadow-[0_0_0_2px_#0066ff]">
            <Photo src={PHOTO.serumDropper} className="aspect-square w-full" />
            <Picked />
            <span className="block px-2.5 py-2">
              <b className="block text-[14px] font-semibold">Vitamin C serum</b>
              <small className="text-[12px] text-[#71717a]">30 ml bottle</small>
            </span>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 text-[13px] font-medium">
          <span className="mr-1 text-[#71717a]">Where</span>
          <span className="rounded-full bg-[#18181b] px-3 py-1.5 text-white">Bathroom shelf</span>
          <span className="rounded-full px-3 py-1.5 text-[#3f3f46] shadow-[0_0_0_1px_#e4e4e7]">Vanity table</span>
          <span className="rounded-full px-3 py-1.5 text-[#3f3f46] shadow-[0_0_0_1px_#e4e4e7]">Outdoors</span>
        </div>
      </main>
    </Desk>
  );
}

const RAIL_COUNTS = [
  { icon: Heart, count: "12.4K", fill: true },
  { icon: MessageCircle, count: "318", fill: false },
  { icon: Bookmark, count: "1,204", fill: false },
  { icon: Share2, count: "96", fill: false },
];

function VideoPhone(): ReactNode {
  return (
    <>
      <IPhone full className="mid">
        <Photo src={PHOTO.founder} sizes="(max-width: 560px) 480px, 520px" className="!absolute inset-0" imgClassName="object-[50%_40%]" />
        <span className="absolute inset-0 bg-[linear-gradient(180deg,rgb(0_0_0/0.35)_0%,transparent_22%,transparent_58%,rgb(0_0_0/0.65)_100%)]" />
        <span className="absolute inset-x-0 top-[62px] flex items-center justify-center gap-6 text-[17px] font-semibold">
          <span className="opacity-70">Following</span>
          <span className="border-b-[3px] border-white pb-1">For You</span>
          <Search className="absolute right-5 size-6" />
        </span>
        <span className="absolute inset-x-6 top-[47%] text-center text-[30px] font-black uppercase leading-[1.08] tracking-[-0.01em] [text-shadow:0_2px_10px_rgb(0_0_0/0.55)]">
          Three drops,
          <br />
          every <span className="text-[#ffd84d]">morning</span>
        </span>
        <span className="absolute bottom-[178px] right-3 flex flex-col items-center gap-[18px] text-[13px] font-semibold [text-shadow:0_1px_4px_rgb(0_0_0/0.5)]">
          <span className="relative mb-2">
            <Monogram name="GL" className="size-[46px] text-[16px] ring-2 ring-white" />
            <span className="absolute -bottom-2 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-[#fe2c55]">
              <Plus className="size-3.5" strokeWidth={3} />
            </span>
          </span>
          {RAIL_COUNTS.map(({ icon: CountIcon, count, fill }) => (
            <span key={count} className="flex flex-col items-center gap-1">
              <CountIcon className={cn("size-[34px]", fill && "fill-white")} />
              {count}
            </span>
          ))}
        </span>
        <span className="absolute bottom-[136px] left-4 right-[86px] text-[15px] leading-snug [text-shadow:0_1px_4px_rgb(0_0_0/0.5)]">
          <b className="block text-[16px]">Glow Lab</b>
          Three drops every morning and your skin does the rest. #skincare #vitaminc
          <span className="mt-2 flex items-center gap-1.5 text-[14px]">
            <Music2 className="size-4" /> Original sound, Glow Lab
          </span>
        </span>
      </IPhone>
      <Toast className="top" title="Your video is ready" note="0:32, lips matched to her voice" stats={<span className="bs-ts">1080p</span>} />
    </>
  );
}

function EditorWindow(): ReactNode {
  return (
    <Desk url="editor/vitamin-c-launch">
      <div className="flex flex-1 flex-col">
        <div className="flex h-12 flex-none items-center gap-3 border-b border-[#efeff1] px-4 text-[14px]">
          <ArrowLeft className="size-[18px] text-[#71717a]" />
          <span className="font-semibold">Vitamin C launch</span>
          <span className="text-[13px] text-[#a1a1aa]">Saved</span>
          <span className="ml-auto flex items-center gap-3 text-[#71717a]">
            <Undo2 className="size-[18px]" />
            <Redo2 className="size-[18px]" />
            <span className="flex items-center gap-1.5 rounded-[8px] bg-[#0066ff] px-3 py-1.5 text-[13px] font-semibold text-white">
              <Download className="size-[15px]" /> Export
            </span>
          </span>
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="flex w-[290px] flex-none flex-col items-center gap-3 border-r border-[#efeff1] bg-[#fafafa] pt-5">
            <span className="relative block h-[372px] w-[210px] overflow-hidden rounded-[12px] shadow-[0_14px_30px_-12px_rgb(0_0_0/0.45)]">
              <Photo src={PHOTO.founderTwo} sizes="240px" className="!absolute inset-0" />
              <span className="absolute inset-x-3 top-[38%] text-center text-[19px] font-black uppercase leading-[1.1] text-white [text-shadow:0_2px_8px_rgb(0_0_0/0.6)]">
                Stop scrolling if your skin feels <span className="text-[#ffd84d]">dull</span>
              </span>
            </span>
            <span className="flex items-center gap-2 font-mono text-[12.5px] text-[#71717a]">
              <Play className="size-3.5" /> 00:02.4 / 00:32.0
            </span>
          </div>
          <div className="flex w-[300px] flex-none flex-col">
            <div className="flex gap-1 border-b border-[#efeff1] p-2 text-[13px]">
              <span className="flex items-center gap-1.5 rounded-[7px] bg-[#f4f4f5] px-2.5 py-1 font-semibold">
                <Lightbulb className="size-[14px] text-[#0066ff]" /> Chat
              </span>
              <span className="flex items-center gap-1.5 px-2.5 py-1 text-[#71717a]">
                <SlidersHorizontal className="size-[14px]" /> Editor
              </span>
            </div>
            <div className="flex flex-col gap-2.5 p-3.5 text-[13.5px] leading-[1.45]">
              <p className="ml-auto max-w-[85%] rounded-[14px] rounded-br-[4px] bg-[#0066ff] px-3 py-2 text-white">
                Make the first line punchier and add upbeat music
              </p>
              <p className="max-w-[92%] rounded-[14px] rounded-bl-[4px] bg-[#f4f4f5] px-3 py-2 text-[#27272a]">
                Done. The video now opens on &quot;Stop scrolling if your skin feels dull&quot;.
              </p>
              <ul className="flex flex-col gap-1.5 rounded-[12px] p-2.5 text-[12.5px] shadow-[0_0_0_1px_#ececef]">
                {["Scene 1 text changed", "Music: Sunny Days, 112 bpm", "Captions timed to the new line"].map((change) => (
                  <li key={change} className="flex items-center gap-2 text-[#3f3f46]">
                    <Check className="size-3.5 text-[#16a34a]" strokeWidth={2.6} /> {change}
                  </li>
                ))}
              </ul>
              <span className="mt-1 flex items-center rounded-[10px] px-3 py-2 text-[#a1a1aa] shadow-[0_0_0_1px_#e4e4e7]">
                Ask for an edit
                <span className="ml-auto grid size-6 place-items-center rounded-[7px] bg-[#0066ff] text-white">
                  <ArrowUp className="size-3.5" />
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </Desk>
  );
}

const ACCOUNTS = [
  { platform: "tiktok", name: "TikTok" },
  { platform: "instagram", name: "Instagram Reels" },
  { platform: "youtube", name: "YouTube Shorts" },
] as const;

function PostWindow(): ReactNode {
  return (
    <>
      <Desk url="schedule">
        <AppRail active="calendar" initials="GL" />
        <main className="flex-1 px-7 pt-5">
          <h4 className="text-[22px] font-bold tracking-[-0.02em]">Post your video</h4>
          <div className="mt-4 flex gap-5">
            <span className="relative block h-[236px] w-[133px] flex-none overflow-hidden rounded-[12px]">
              <Photo src={PHOTO.ringLight} sizes="160px" className="!absolute inset-0" />
              <span className="absolute bottom-2 left-2 rounded-[5px] bg-black/60 px-1.5 text-[11.5px] font-semibold tabular-nums text-white">0:32</span>
            </span>
            <div className="w-[330px]">
              <p className="text-[12.5px] font-semibold text-[#71717a]">Caption</p>
              <p className="mt-1.5 rounded-[10px] px-3 py-2.5 text-[13.5px] leading-[1.45] shadow-[0_0_0_1px_#e4e4e7]">
                Glow in 7 days. Two drops every morning and your skin does the rest.
                <span className="text-[#0066ff]"> #skincare #vitaminc</span>
              </p>
              <p className="mt-3.5 text-[12.5px] font-semibold text-[#71717a]">Post to</p>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {ACCOUNTS.map((account) => (
                  <li key={account.platform} className="flex items-center gap-2.5 rounded-[10px] bg-[#f7f7f9] px-3 py-2 text-[13.5px]">
                    <PlatformLogo platform={account.platform} className="size-[18px]" />
                    <span className="font-medium">{account.name}</span>
                    <span className="text-[12.5px] text-[#8a8a93]">@glowlab.ng</span>
                    <span className="ml-auto flex h-[18px] w-[30px] items-center justify-end rounded-full bg-[#34c759] p-[2px]">
                      <span className="size-[14px] rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)]" />
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3.5 flex items-center gap-2 text-[13px]">
                <span className="flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 font-medium shadow-[0_0_0_1px_#e4e4e7]">
                  <CalendarClock className="size-[15px] text-[#0066ff]" /> Tue 16 Dec, 6:30 pm
                </span>
                <span className="text-[12px] font-medium text-[#15803d]">Best time for your viewers</span>
              </div>
            </div>
          </div>
        </main>
      </Desk>
      <Toast
        title="Posted to 3 platforms"
        note="12.4K views in the first day"
        stats={
          <span className="bs-ts green">
            <TrendingUp className="size-3" /> 38%
          </span>
        }
      />
    </>
  );
}

export const STEP_ART: readonly { readonly art: ReactNode; readonly sky: string }[] = [
  { art: <IdeasPhone />, sky: "left 80%" },
  { art: <ChooseWindow />, sky: "center 60%" },
  { art: <VideoPhone />, sky: "right 75%" },
  { art: <EditorWindow />, sky: "left 60%" },
  { art: <PostWindow />, sky: "right 65%" },
];
