"use client";

import { useState, type ReactNode } from "react";

import { useIndustry } from "@/features/industry/industry-context";

import { MAX_GROUP_NOTES } from "../types";

/** The notes on one group, such as a property's size and price. The script writer reads them. */
export function GroupNotesForm({ name, initial, onSave, onClose }: { readonly name: string; readonly initial: string; readonly onSave: (about: string) => void; readonly onClose: () => void }): ReactNode {
  const { words } = useIndustry();
  const [about, setAbout] = useState(initial);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (about.trim() !== initial) onSave(about.trim());
        onClose();
      }}
    >
      <textarea
        autoFocus
        rows={3}
        maxLength={MAX_GROUP_NOTES}
        aria-label={`Notes about ${name}`}
        placeholder={words.sampleNotes}
        value={about}
        onChange={(event) => setAbout(event.target.value)}
        className="w-full rounded-xl border border-hairline bg-paper px-4 py-3 text-sm text-ink placeholder:text-ink-soft outline-none focus:border-ink/30"
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn btn-ghost btn-sm">
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm">
          Save
        </button>
      </div>
    </form>
  );
}
