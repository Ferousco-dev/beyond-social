import { type ReactNode } from "react";

import { EditorScreen, SafariToolbar } from "../safari-editor";

/**
 * The hero's product video, in one browser window like Lumo's hero. Set
 * HERO_VIDEO to the file in /public (an .mp4, ideally 16:10 and under 4 MB)
 * and the window plays it on a silent loop; HERO_POSTER is its first frame.
 * Browsers keep both for a year, so a new video gets the next number in its
 * name. While HERO_VIDEO is null the window shows the editor as a still screen.
 */
const HERO_VIDEO: string | null = "/brand/hero-tour-4.mp4";
const HERO_POSTER = "/brand/hero-tour-3.jpg";

export function HeroShowcase(): ReactNode {
  return (
    <div className="relative z-10 mx-auto w-full max-w-[1100px] pt-14 sm:pt-16" inert>
      <div className="relative overflow-hidden rounded-t-[14px] [container-type:inline-size] md:overflow-visible">
        {HERO_VIDEO ? (
          <div className="relative overflow-hidden rounded-t-[1.4em] bg-white text-[1cqw] shadow-[0_3em_8em_-3em_rgba(0,71,179,0.45)]">
            <SafariToolbar url="dashboard" />
            <video
              src={HERO_VIDEO}
              poster={HERO_POSTER}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-label="A property agent making a home tour in Beyond Social: the script, the finished video, the posts, the schedule and the views"
              className="-mb-px block aspect-[16/10] w-full bg-white object-cover object-top"
            />
          </div>
        ) : (
          <div
            role="img"
            aria-label="The Beyond Social editor: the AI adds a title to a serum video when asked, then the video is scheduled for the best time on TikTok"
            className="relative ml-[-53.9cqw] w-[154cqw] overflow-hidden rounded-t-[1.4em] border border-b-0 border-[#e4e4e7] bg-white text-[1.54cqw] shadow-[0_3em_8em_-3em_rgba(0,71,179,0.45)] md:ml-0 md:w-auto md:text-[1cqw]"
          >
            <SafariToolbar url="editor/serum-launch" />
            <EditorScreen />
          </div>
        )}
      </div>
    </div>
  );
}
