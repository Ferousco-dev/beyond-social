"use client";

import { useState, type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { X } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";

import { type ShownReference } from "../use-reference";

/** The video to follow, asked for inside a longer form: a link, then the video itself. */
export function ReferenceField({
  reference,
  problem,
  placeholder = "TikTok, Instagram or YouTube link",
  onLink,
  onRemove,
}: {
  reference: ShownReference | null;
  problem: string | null;
  placeholder?: string;
  /** Returns why the link cannot be used, or null when it can. */
  onLink: (url: string) => string | null;
  onRemove: () => void;
}): ReactNode {
  const [url, setUrl] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const message = wrong ?? problem;

  function add(): void {
    if (url.trim() === "") return;
    const refused = onLink(url);
    setWrong(refused);
    if (refused === null) setUrl("");
  }

  if (reference) {
    return (
      <div className="relative grid aspect-[9/16] w-32 place-items-center overflow-hidden rounded-2xl bg-black text-white">
        {reference.src ? (
          <video src={reference.src} controls playsInline preload="metadata" aria-label="Reference video" className="size-full object-cover" />
        ) : reference.embed ? (
          <iframe src={reference.embed} title="Reference video" allow="encrypted-media; picture-in-picture" className="size-full border-0" />
        ) : reference.loading ? (
          <Spinner className="size-5" />
        ) : (
          <PlatformLogo platform={reference.platform} className="size-6" />
        )}
        <button type="button" onClick={onRemove} aria-label="Remove the reference video" className="absolute right-1.5 top-1.5 grid size-7 cursor-pointer place-items-center rounded-full bg-black/60 text-white focus-visible:outline-2 focus-visible:outline-primary">
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setWrong(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add();
          }}
          onBlur={add}
          inputMode="url"
          aria-label="Reference video link"
          aria-invalid={message ? true : undefined}
          placeholder={placeholder}
          className="h-11 min-w-0 flex-1 rounded-full border border-hairline bg-paper px-4 text-sm text-ink placeholder:text-ink-soft focus:border-ink/30 focus:outline-none"
        />
        <button type="button" onClick={add} disabled={url.trim() === ""} className="btn btn-secondary btn-md h-11">
          Add
        </button>
      </div>
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  );
}
