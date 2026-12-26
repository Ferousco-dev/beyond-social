"use client";

import { useState, type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { Spinner } from "@/components/ui/spinner";

import { type ShownReference } from "../use-reference";
import { OptionSheet } from "./option-sheet";

/** Paste a link, or watch the video already added. */
export function ReferenceSheet({
  open,
  reference,
  onLink,
  onUse,
  onClose,
}: {
  open: boolean;
  reference: ShownReference | null;
  /** Returns why the link cannot be used, or null when it can. */
  onLink: (url: string) => string | null;
  /** Keeps the video shown and closes the sheet. Omit it where the video is only watched. */
  onUse?: () => void;
  onClose: () => void;
}): ReactNode {
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <OptionSheet open={open} title="Reference video" onClose={onClose}>
      {reference ? (
        <div className="mx-auto grid aspect-[9/16] w-full max-w-[calc(60vh*9/16)] place-items-center overflow-hidden rounded-2xl bg-black">
          {reference.src ? (
            <video src={reference.src} controls autoPlay playsInline className="size-full object-contain" />
          ) : reference.embed ? (
            <iframe src={reference.embed} title="Reference video" allow="autoplay; encrypted-media; picture-in-picture" className="size-full border-0" />
          ) : reference.loading ? (
            <Spinner className="size-6 text-white" />
          ) : null}
        </div>
      ) : null}
      {reference && onUse && (reference.src || reference.embed) ? (
        <button type="button" className="btn btn-primary btn-md mx-auto mt-4 flex" onClick={onUse}>
          Use this video
        </button>
      ) : null}
      {reference ? null : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const wrong = onLink(url);
            setProblem(wrong);
            if (wrong === null) setUrl("");
          }}
          className="flex flex-col gap-3"
        >
          <div className="flex items-center gap-3 text-ink">
            {(["tiktok", "instagram", "youtube"] as const).map((platform) => (
              <PlatformLogo key={platform} platform={platform} className="size-5" />
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                setProblem(null);
              }}
              autoFocus
              inputMode="url"
              aria-label="Video link"
              placeholder="Paste a link"
              className="h-11 min-w-0 flex-1 rounded-full border border-hairline bg-paper px-4 text-sm text-ink placeholder:text-ink-soft focus:border-ink/30 focus:outline-none"
            />
            <button type="submit" disabled={url.trim() === ""} className="btn btn-primary btn-md h-11">
              Add
            </button>
          </div>
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
        </form>
      )}
    </OptionSheet>
  );
}
