import { type ReactNode } from "react";

import { ArrowUp, Check, Mic, Package, Play, UserRound } from "@/components/icons";

import { AppRail, BrandMark, Desk, PHOTO, Photo } from "./frames";

const USES = [
  { icon: UserRound, label: "Your face" },
  { icon: Mic, label: "Your voice" },
  { icon: Package, label: "Serum photo" },
];

function ChatWindow(): ReactNode {
  return (
    <Desk url="create" className="why">
      <AppRail active="videos" initials="GL" />
      <main className="flex flex-1 flex-col px-8 pt-6">
        <div className="flex w-[470px] flex-col gap-3 text-[14px] leading-[1.45]">
          <p className="ml-auto max-w-[80%] rounded-[16px] rounded-br-[5px] bg-[#0066ff] px-3.5 py-2.5 text-white">
            Make a 30-second ad for my serum, with me in it
          </p>
          <div className="flex items-start gap-2.5">
            <span className="grid size-8 flex-none place-items-center rounded-full bg-white shadow-[0_0_0_1px_#e4e4e7]">
              <BrandMark size={15} />
            </span>
            <div className="flex flex-col gap-2.5">
              <p className="rounded-[16px] rounded-tl-[5px] bg-[#f4f4f5] px-3.5 py-2.5 text-[#27272a]">
                Done. It uses your face, your voice and the serum photo you added.
              </p>
              <div className="flex gap-3.5 rounded-[14px] p-2.5 shadow-[0_0_0_1px_#e4e4e7,0_6px_16px_-10px_rgb(0_0_0/0.2)]">
                <span className="relative block h-[176px] w-[99px] flex-none overflow-hidden rounded-[10px]">
                  <Photo src={PHOTO.founder} sizes="120px" className="!absolute inset-0" imgClassName="object-[50%_35%]" />
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid size-9 place-items-center rounded-full bg-black/45 text-white">
                      <Play className="size-4 fill-current" />
                    </span>
                  </span>
                  <span className="absolute bottom-1.5 left-1.5 rounded-[5px] bg-black/60 px-1 text-[11px] font-semibold tabular-nums text-white">0:30</span>
                </span>
                <span className="flex flex-col py-1">
                  <b className="text-[15px] font-semibold">Vitamin C serum ad</b>
                  <small className="text-[12.5px] text-[#71717a]">9:16, ready to post</small>
                  <span className="mt-3 flex flex-col gap-1.5 text-[12.5px] text-[#3f3f46]">
                    {USES.map(({ icon: UseIcon, label }) => (
                      <span key={label} className="flex items-center gap-1.5">
                        <UseIcon className="size-3.5 text-[#71717a]" /> {label}
                        <Check className="size-3.5 text-[#16a34a]" strokeWidth={2.6} />
                      </span>
                    ))}
                  </span>
                </span>
              </div>
            </div>
          </div>
          <span className="mt-1 flex items-center rounded-[12px] px-3.5 py-2.5 text-[#a1a1aa] shadow-[0_0_0_1px_#e4e4e7]">
            Ask for a change
            <span className="ml-auto grid size-7 place-items-center rounded-[8px] bg-[#0066ff] text-white">
              <ArrowUp className="size-4" />
            </span>
          </span>
        </div>
      </main>
    </Desk>
  );
}

function LockScreen(): ReactNode {
  return (
    <div className="bs-lock">
      <span className="bs-lock-date">Tuesday 16 December</span>
      <span className="bs-lock-time">9:41</span>
      <div className="bs-ios-note mt-5">
        <span className="bs-ios-note-icon">
          <BrandMark size={20} />
        </span>
        <span className="min-w-0 flex-1 text-[15px] leading-[1.3]">
          <span className="flex items-baseline">
            <b className="font-semibold">Your how-to video is taking off</b>
            <small className="ml-auto pl-2 text-[13px] text-[#8a8a93]">now</small>
          </span>
          3x your usual views in a day. Make two more like it this week?
        </span>
        <Photo src={PHOTO.serumStone} sizes="80px" className="size-[38px] self-center rounded-[8px]" />
      </div>
      <div className="bs-ios-note mt-2">
        <span className="bs-ios-note-icon">
          <BrandMark size={20} />
        </span>
        <span className="min-w-0 flex-1 text-[15px] leading-[1.3]">
          <span className="flex items-baseline">
            <b className="font-semibold">Next week is planned</b>
            <small className="ml-auto pl-2 text-[13px] text-[#8a8a93]">1h ago</small>
          </span>
          5 videos ready to check, starting Monday at 9 am.
        </span>
      </div>
    </div>
  );
}

/**
 * Why Beyond Social, laid out like Lumo's "Meet Lumi": the problem as one big
 * quote, then two solution cards, each a real screen on a patch of sky.
 */
export function HomeWhy(): ReactNode {
  return (
    <section id="why" aria-labelledby="why-title" className="bs-section">
      <header className="bs-split-head">
        <div>
          <span className="bs-tag">Why Beyond Social</span>
          <h2 id="why-title" className="bs-title">
            The video team you
            <br />
            never had to hire.
          </h2>
        </div>
        <p className="bs-sub">Posting every day works. Filming and editing every day does not fit in a week.</p>
      </header>

      <div className="bs-ps">
        <article className="bs-ps-card bs-ps-problem">
          <span className="bs-pill">Problem</span>
          <figure className="bs-quote">
            <blockquote>
              A 30-second video still takes a shoot, an edit and an afternoon. So most days, nothing goes out.
            </blockquote>
            <figcaption>
              <span className="bs-mark">
                <BrandMark size={20} />
              </span>
              <span>
                <b>Why we built Beyond Social</b>
                <small>The Beyond Social team</small>
              </span>
            </figcaption>
          </figure>
        </article>

        <article className="bs-ps-card">
          <span className="bs-pill">Solution</span>
          <div className="bs-patch bs-sky" aria-hidden>
            <ChatWindow />
          </div>
          <p className="bs-ps-text">
            Every video can use <em>your face, your voice</em> and <em>your products</em>, with lips that match the words.
          </p>
          <span className="bs-hash"># Looks and sounds like you</span>
        </article>

        <article className="bs-ps-card">
          <span className="bs-pill">Solution</span>
          <div className="bs-patch bs-sky right" aria-hidden>
            <LockScreen />
          </div>
          <p className="bs-ps-text">
            It sees <em>what your viewers watch</em> and plans what to make next.
          </p>
          <span className="bs-hash"># Knows what to make next</span>
        </article>
      </div>
    </section>
  );
}
