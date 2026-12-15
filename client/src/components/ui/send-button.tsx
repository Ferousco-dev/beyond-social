"use client";

import { ArrowUp } from "@/components/icons";
import { cn } from "@/lib/utils";

/**
 * The one send button, as in the owner's stokk chat: a solid round button with
 * a bold arrow. While a reply is on its way it becomes Stop, a white square.
 * Build every chat composer with this; hand-made send buttons are refused by the guard.
 */
export function SendButton({ busy, empty, onStop, className }: { readonly busy: boolean; readonly empty: boolean; readonly onStop: () => void; readonly className?: string }) {
  const shape = cn(
    "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
    className,
  );
  if (busy) {
    return (
      <button type="button" onClick={onStop} aria-label="Stop" title="Stop" className={shape}>
        <span className="size-3.5 rounded-[3px] bg-primary-foreground" aria-hidden />
      </button>
    );
  }
  return (
    <button type="submit" disabled={empty} aria-label="Send" className={cn(shape, "disabled:cursor-not-allowed disabled:opacity-40")}>
      <ArrowUp size={19} strokeWidth={2} aria-hidden />
    </button>
  );
}
