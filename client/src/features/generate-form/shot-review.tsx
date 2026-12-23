"use client";

import { editCut, editSays, editShows, MAX_CUT_CHARS, MAX_SAYS_CHARS, MAX_SHOWS_CHARS, type DraftPart } from "./review-plan";

const fieldClass =
  "w-full resize-none [field-sizing:content] rounded-lg border border-hairline bg-paper px-2.5 py-2 text-sm leading-relaxed text-ink placeholder:text-ink-soft/70 focus:outline-none focus:border-ink/30 focus:ring-4 focus:ring-ink/5";

const rowsFor = (text: string): number => Math.min(4, Math.max(1, Math.ceil(text.length / 28)));

function Seconds({ value }: { value: number }) {
  return <span className="mt-2 w-8 shrink-0 text-right text-xs tabular-nums text-ink-soft">{value}s</span>;
}

/** The planned video, shot by shot, to read and change before any credit is spent. */
export function ShotReview({ parts, onChange, disabled = false }: { parts: readonly DraftPart[]; onChange: (parts: DraftPart[]) => void; disabled?: boolean }) {
  return (
    <ol className="flex flex-col gap-3" aria-label="Shots">
      {parts.map((part, index) => (
        <li key={index} className="flex flex-col gap-2 rounded-2xl border border-hairline bg-paper p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ink">Part {index + 1}</span>
            <span className="tabular-nums text-ink-soft">
              {part.talk ? "To camera · " : ""}
              {part.seconds}s
            </span>
          </div>
          {part.cuts && part.cuts.length > 0 ? (
            part.cuts.map((cut, cutIndex) => (
              <div key={cutIndex} className="flex gap-2">
                <Seconds value={cut.seconds} />
                <textarea
                  value={cut.shows}
                  onChange={(event) => onChange(editCut(parts, index, cutIndex, event.target.value))}
                  rows={rowsFor(cut.shows)}
                  maxLength={MAX_CUT_CHARS}
                  disabled={disabled}
                  aria-label={`Part ${index + 1}, shot ${cutIndex + 1}`}
                  className={fieldClass}
                />
              </div>
            ))
          ) : (
            <div className="flex gap-2">
              <Seconds value={part.seconds} />
              <textarea
                value={part.shows}
                onChange={(event) => onChange(editShows(parts, index, event.target.value))}
                rows={rowsFor(part.shows)}
                maxLength={MAX_SHOWS_CHARS}
                disabled={disabled}
                aria-label={`Part ${index + 1}, shot 1`}
                className={fieldClass}
              />
            </div>
          )}
          {part.says !== "" || part.talk ? (
            <div className="flex gap-2">
              <span className="mt-2 w-8 shrink-0 text-right text-xs text-ink-soft">Says</span>
              <textarea
                value={part.says}
                onChange={(event) => onChange(editSays(parts, index, event.target.value))}
                rows={rowsFor(part.says)}
                maxLength={MAX_SAYS_CHARS}
                disabled={disabled}
                aria-label={`Part ${index + 1}, words`}
                className={`${fieldClass} bg-cloud`}
              />
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
