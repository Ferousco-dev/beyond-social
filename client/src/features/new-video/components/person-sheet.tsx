"use client";

import { type ReactNode } from "react";

import { type LibraryAsset } from "@/features/asset-library/types";

import { OptionSheet } from "./option-sheet";
import { PickedMedia } from "./picked-media";

/** Everyone saved, whichever asset they are in. One tap puts them in the video. */
export function PersonSheet({ open, people, onPick, onClose }: { open: boolean; people: readonly LibraryAsset[]; onPick: (person: LibraryAsset) => void; onClose: () => void }): ReactNode {
  return (
    <OptionSheet open={open} title="Who is in the video?" onClose={onClose}>
      <ul className="grid grid-cols-3 gap-4 pt-1.5 sm:grid-cols-4">
        {people.map((person) => (
          <li key={person.id}>
            <button type="button" onClick={() => onPick(person)} className="w-full cursor-pointer rounded-2xl text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span className="relative block aspect-square overflow-hidden rounded-full bg-cloud">
                <PickedMedia asset={person} />
              </span>
              <span className="mt-2 block truncate text-sm font-semibold text-ink">{person.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </OptionSheet>
  );
}
