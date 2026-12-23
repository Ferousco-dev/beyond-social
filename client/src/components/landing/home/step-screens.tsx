import { type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import {
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  Check,
  Download,
  Lightbulb,
  Play,
  Redo2,
  SlidersHorizontal,
  TrendingUp,
  Undo2,
} from "@/components/icons";

import { AppRail, Desk, PHOTO, Photo, RealScreen, SCREEN, Toast } from "./frames";

/*
 * The five "how it works" pictures. The first three are stills of the real
 * app; the last two are drawn, for screens the recording does not have. Each
 * sits in a Safari window on a plain blue backdrop, cropped by the tile edge.
 */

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

export const STEP_ART: readonly { readonly art: ReactNode }[] = [
  { art: <RealScreen url="dashboard/new" src={SCREEN.newVideo} /> },
  { art: <RealScreen url="dashboard/new" src={SCREEN.configure} /> },
  { art: <RealScreen url="dashboard/new" src={SCREEN.review} /> },
  { art: <EditorWindow /> },
  { art: <PostWindow /> },
];
