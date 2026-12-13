"use client";

import { cn } from "@/lib/utils";

const chipClass =
  "inline-flex min-h-9 cursor-pointer items-center rounded-full border px-3.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60";

export function Chip({
  selected,
  onClick,
  disabled,
  small,
  title,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
  /** A tighter chip for dense rows. */
  small?: boolean;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      title={title}
      className={cn(
        chipClass,
        small && "min-h-7 px-2.5 text-xs",
        selected ? "border-primary bg-primary/10 font-medium text-primary" : "border-hairline bg-paper text-ink hover:bg-cloud",
      )}
    >
      {children}
    </button>
  );
}
