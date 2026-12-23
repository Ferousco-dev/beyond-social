"use client";

import type { CastMember } from "@/features/cast/types";
import { castPicture, castTitle } from "@/features/cast/cast-view";

import { castChoices, chosenCast } from "./review-plan";

/**
 * The saved cast this video can show again. Picking one makes the video use
 * that member's look word for word, which is what keeps the face the same.
 * Picking them again lets go, back to the look the form had.
 */
export function CastPick({
  cast,
  look,
  aspectRatio,
  onPick,
  disabled = false,
}: {
  cast: readonly CastMember[];
  look: string;
  aspectRatio: string;
  onPick: (member: CastMember | null) => void;
  disabled?: boolean;
}) {
  const choices = castChoices(cast, aspectRatio);
  if (choices.length === 0) return null;
  const chosen = chosenCast(cast, look, aspectRatio);
  return (
    <section aria-label="Cast" className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold text-ink">Cast</h3>
      <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {choices.map((member) => {
          const picked = chosen?.id === member.id;
          const title = castTitle(member);
          return (
            <li key={member.id} className="shrink-0">
              <button
                type="button"
                aria-pressed={picked}
                aria-label={title}
                disabled={disabled}
                title={member.look}
                onClick={() => onPick(picked ? null : member)}
                className={`flex w-20 cursor-pointer flex-col gap-1 rounded-xl p-1 text-left focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default ${picked ? "bg-primary/10 ring-2 ring-primary" : "hover:bg-cloud"}`}
              >
                <span aria-hidden className="block aspect-[4/5] w-full rounded-lg bg-cloud bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(castPicture(member))})` }} />
                <span className="truncate px-0.5 text-xs font-medium text-ink">{title}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
