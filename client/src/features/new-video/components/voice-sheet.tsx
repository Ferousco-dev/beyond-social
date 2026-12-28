"use client";

import { type ReactNode } from "react";

import { Plus } from "@/components/icons";
import { type LibraryAsset } from "@/features/asset-library/types";

import { OptionSheet } from "./option-sheet";
import { PlayVoice } from "./play-voice";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** Whose voice the person speaks in: a saved one, heard before it is picked, or a new one. */
export function VoiceSheet({ open, voices, onPick, onAdd, onClose }: { open: boolean; voices: readonly LibraryAsset[]; onPick: (voice: LibraryAsset) => void; onAdd: () => void; onClose: () => void }): ReactNode {
  return (
    <OptionSheet open={open} title="Pick their voice" onClose={onClose}>
      <ul className="flex flex-col gap-2">
        {voices.map((voice) => (
          <li key={voice.id} className="flex h-16 items-center gap-1 rounded-full bg-cloud p-1.5 pr-4">
            <PlayVoice asset={voice} />
            <button type="button" onClick={() => onPick(voice)} className={`h-full min-w-0 flex-1 cursor-pointer truncate rounded-full px-2 text-left text-sm font-semibold text-ink ${FOCUS}`}>
              {voice.label}
            </button>
          </li>
        ))}
        <li>
          <button type="button" onClick={onAdd} className={`flex h-16 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-dashed border-ink/20 text-sm font-medium text-ink hover:bg-cloud ${FOCUS}`}>
            <Plus className="size-5" aria-hidden />
            Add a voice
          </button>
        </li>
      </ul>
    </OptionSheet>
  );
}
