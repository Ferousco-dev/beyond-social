"use client";

import { useState, type ReactNode } from "react";

import { Spinner } from "@/components/ui/spinner";
import { FormStatus } from "@/features/auth/components/form-status";
import { useIndustry } from "@/features/industry/industry-context";
import { OptionSheet } from "@/features/new-video/components/option-sheet";
import { useLoad } from "@/lib/hooks/use-load";

import { getSetup } from "../actions";
import { videoNeeds, type Setup, type VideoNeed } from "../setup";
import { StepProperty } from "./step-property";
import { StepYou } from "./step-you";

import "@/features/auth/auth.css";

/**
 * What a first video is made from, asked for when one is made and never at
 * sign-up: the person, then their property. It is a pop-up over New Video, so
 * the words already typed are still there afterwards.
 */
export function VideoSetup({ start, hasPlaces, onClose, onDone }: { /** The page to open on, or null for the first one still missing. */ readonly start: VideoNeed | null; readonly hasPlaces: boolean; readonly onClose: () => void; readonly onDone: (skipped: boolean) => void }): ReactNode {
  const { words } = useIndustry();
  const read = useLoad(getSetup, "video-setup");
  const [saved, setSaved] = useState<Setup | null>(null);
  const [at, setAt] = useState<VideoNeed | null>(start);
  const loaded = read.status === "done" && read.value.ok ? read.value.setup : null;
  const setup = saved ?? loaded;
  const failed = read.status === "failed" || (read.status === "done" && !read.value.ok);
  const screen = at ?? (loaded ? (videoNeeds(loaded, hasPlaces)[0] ?? "property") : null);

  function afterYou(): void {
    if (loaded && videoNeeds(loaded, hasPlaces).includes("property")) setAt("property");
    else onDone(false);
  }

  return (
    <OptionSheet open title={screen === "you" ? "Add yourself" : `Add your ${words.one}`} onClose={onClose}>
      <div className="bs-auth bs-auth-sheet">
        <div key={screen} className="bs-auth-column bs-setup bs-onb-step">
          {failed ? (
            <FormStatus status="error" message="We could not open this. Close it and try again." />
          ) : setup === null || screen === null ? (
            <Spinner className="mx-auto size-5" />
          ) : screen === "you" ? (
            <StepYou setup={setup} onSaved={setSaved} onNext={afterYou} />
          ) : (
            <StepProperty setup={setup} onSaved={setSaved} onSkip={() => onDone(true)} onNext={() => onDone(false)} />
          )}
        </div>
      </div>
    </OptionSheet>
  );
}
