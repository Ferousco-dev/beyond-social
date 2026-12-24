"use client";

import { type Route } from "next";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { ArrowUp, Clapperboard, Plus, X } from "@/components/icons";
import { clearDraft } from "@/features/generate-form/draft";
import { type AvatarPack } from "@/features/generate-form/form-shell-support";
import { AVATAR_PACK_KEY, type ChosenPerson } from "@/features/new-video/components/avatar-pack-panel";
import { OWN_IDEA_KEY, type OwnIdea } from "@/features/new-video/components/own-idea-panel";

import { groupChoices, groupNeeds, groupVideoStart, MAX_WISH } from "../group-video";
import { KIND_META, type LibraryAsset } from "../types";

import { GroupPicks } from "./group-picks";

const QUICK_KEY = "bs:quick-start";
const STALE_KEYS = ["bs:generate-draft", "bs:approved-script"] as const;

/**
 * The one button a group has for making a video. While the group is missing a
 * face or a place it adds that; once it has both it opens the wish box.
 */
export function GroupVideoButton({
  items,
  onNeed,
  onAsk,
}: {
  items: readonly LibraryAsset[];
  onNeed: (kind: "face" | "environment") => void;
  onAsk: () => void;
}): ReactNode {
  const needs = groupNeeds(items);
  if (needs) {
    return (
      <button type="button" onClick={() => onNeed(needs)} className="btn btn-secondary btn-sm">
        <Plus aria-hidden />
        Add a {KIND_META[needs].singular}
      </button>
    );
  }
  return (
    <button type="button" onClick={onAsk} className="btn btn-primary btn-sm">
      <Clapperboard aria-hidden />
      Make a video
    </button>
  );
}

/**
 * Asks what the person wants and opens the video with the whole group
 * already in it: the face, the voice and every place.
 */
export function GroupWishForm({ name, items, onClose }: { name: string; items: readonly LibraryAsset[]; onClose: () => void }): ReactNode {
  const router = useRouter();
  const [wish, setWish] = useState("");
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const choices = groupChoices(items);
  const kept = items.filter((item) => !left.has(item.id));
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function start(): void {
    const made = groupVideoStart(name, kept, wish);
    if (!made || opening) return;
    setOpening(true);
    try {
      clearDraft();
      for (const key of STALE_KEYS) window.sessionStorage.removeItem(key);
      const person: ChosenPerson & AvatarPack = made.start;
      const own: OwnIdea = { objective: made.idea };
      window.sessionStorage.setItem(AVATAR_PACK_KEY, JSON.stringify(person));
      window.sessionStorage.setItem(OWN_IDEA_KEY, JSON.stringify(own));
      window.sessionStorage.setItem(QUICK_KEY, "true");
    } catch {
      setOpening(false);
      setError("This browser could not save your choice. Check its storage settings and try again.");
      return;
    }
    router.push("/dashboard/videos/new" as Route);
  }

  const empty = wish.trim() === "" || groupNeeds(kept) !== null;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        start();
      }}
      className="rounded-[22px] border border-hairline bg-cloud transition-colors focus-within:border-ink/25"
    >
      <textarea
        value={wish}
        onChange={(event) => setWish(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            start();
          }
        }}
        maxLength={MAX_WISH}
        rows={2}
        autoFocus
        aria-label="What do you want?"
        placeholder="What do you want?"
        className="field-sizing-content block max-h-48 min-h-14 w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-6 text-ink placeholder:text-ink-soft focus:outline-none focus-visible:outline-none"
      />
      {error ? (
        <p role="alert" className="px-4 pb-1 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex items-end gap-2 p-2 pl-3">
        <GroupPicks choices={choices} left={left} onChange={setLeft} className="min-w-0 flex-1" />
        <button type="button" onClick={onClose} aria-label="Cancel" className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-paper hover:text-ink [&_svg]:size-4">
          <X aria-hidden />
        </button>
        <button
          type="submit"
          disabled={empty || opening}
          aria-busy={opening}
          aria-label="Generate"
          className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:cursor-default disabled:opacity-35 [&_svg]:size-4"
        >
          <ArrowUp aria-hidden />
        </button>
      </div>
    </form>
  );
}
