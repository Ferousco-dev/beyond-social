"use client";

import Link from "next/link";
import { useState, type KeyboardEvent } from "react";

import { Chip } from "@/components/ui/choice-chips";

import { PacingNote } from "./length-picker";
import { LENGTHS, LONG_LENGTHS, clampLength } from "./pacing";

const OPTIONS: readonly number[] = [...LENGTHS, ...LONG_LENGTHS];

const label = (length: number): string =>
  length >= 60 ? `${length / 60} min` : `${length}s`;

/**
 * Video length as small chips, short to long, plus Custom for any whole number
 * of seconds. Under them, what it costs against what the person has.
 */
export function LengthScroller({
  value,
  onChange,
  spoken,
  cost,
  balance,
}: {
  value: number;
  onChange: (seconds: number) => void;
  spoken: string;
  cost: number | null;
  balance: number | null;
}) {
  const [customOpen, setCustomOpen] = useState(() => !OPTIONS.includes(value));
  const [draft, setDraft] = useState(() =>
    OPTIONS.includes(value) ? "" : String(value),
  );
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
  const short = cost !== null && balance !== null && cost > balance;

  return (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label="Video length"
        className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0"
      >
        {OPTIONS.map((length) => (
          <Chip
            key={length}
            small
            selected={!custom && value === length}
            onClick={() => {
              setCustomOpen(false);
              onChange(length);
            }}
          >
            <span className="tabular-nums">{label(length)}</span>
          </Chip>
        ))}
        <Chip small selected={custom} onClick={() => setCustomOpen(true)}>
          Custom
        </Chip>
      </div>
      {custom ? (
        <label className="flex h-8 w-fit items-center gap-1 rounded-full border border-hairline bg-paper pl-3 pr-2.5 text-[13px] text-ink-soft focus-within:border-primary">
          <input
            value={draft}
            onChange={(event) =>
              setDraft(event.target.value.replace(/\D/gu, "").slice(0, 3))
            }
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
      {cost !== null ? (
        <p
          role="status"
          className={
            short ? "text-xs text-destructive" : "text-xs text-ink-soft"
          }
        >
          <span className="tabular-nums">About {cost} credits</span>
          {balance !== null ? (
            <span className="tabular-nums"> · you have {balance}</span>
          ) : null}
          {short ? (
            <>
              {" · "}
              <Link
                href="/dashboard/settings/billing"
                className="font-medium underline underline-offset-2"
              >
                Top up
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      <PacingNote spoken={spoken} seconds={value} onPick={onChange} />
    </div>
  );
}
