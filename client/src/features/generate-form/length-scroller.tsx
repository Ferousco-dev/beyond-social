"use client";

import { useState, type KeyboardEvent } from "react";

import { Select } from "@/components/ui/select";

import { PacingNote } from "./length-picker";
import { LENGTHS, LONG_LENGTHS, clampLength } from "./pacing";

const OPTIONS: readonly number[] = [...LENGTHS, ...LONG_LENGTHS];
const CUSTOM = "custom";

const label = (length: number): string => (length >= 60 ? `${length / 60} min` : `${length}s`);

const CHOICES = [...OPTIONS.map((length) => ({ value: String(length), label: label(length) })), { value: CUSTOM, label: "Custom" }];

/**
 * Video length as one dropdown, short to long, with Custom for any whole
 * number of seconds typed beside it.
 */
export function LengthSelect({ value, onChange }: { value: number; onChange: (seconds: number) => void }) {
  const [customOpen, setCustomOpen] = useState(() => !OPTIONS.includes(value));
  const [draft, setDraft] = useState(() => (OPTIONS.includes(value) ? "" : String(value)));
  const custom = customOpen || !OPTIONS.includes(value);

  const commit = (): void => {
    const typed = Number.parseInt(draft, 10);
    if (Number.isNaN(typed)) return;
    const seconds = clampLength(typed);
    setDraft(String(seconds));
    onChange(seconds);
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Select
        aria-label="Video length"
        value={custom ? CUSTOM : String(value)}
        onValueChange={(picked) => {
          if (picked === CUSTOM) {
            setCustomOpen(true);
            return;
          }
          setCustomOpen(false);
          onChange(Number(picked));
        }}
        options={CHOICES}
        className="h-9 w-24 text-[13px] tabular-nums"
      />
      {custom ? (
        <label className="flex h-9 w-fit items-center gap-1 rounded-[10px] border border-hairline bg-paper pl-3 pr-2.5 text-[13px] text-ink-soft focus-within:border-ink/30">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value.replace(/\D/gu, "").slice(0, 3))}
            onBlur={commit}
            onKeyDown={onKey}
            inputMode="numeric"
            autoFocus={customOpen && draft === ""}
            placeholder="45"
            aria-label="Length in seconds"
            className="w-9 bg-transparent text-right tabular-nums text-ink outline-none"
          />
          sec
        </label>
      ) : null}
    </div>
  );
}

/** Whether the words fit in this length. */
export function LengthNotes({
  value,
  onChange,
  spoken,
}: {
  value: number;
  onChange: (seconds: number) => void;
  spoken: string;
}) {
  return (
    <div className="flex flex-col gap-2 empty:hidden">
      <PacingNote spoken={spoken} seconds={value} onPick={onChange} />
    </div>
  );
}
