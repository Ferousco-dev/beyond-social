import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The one small box that makes faces and voices usable. One tick covers every
 * face and voice it sits above, so nobody has to approve them one by one.
 */
export function ConsentCheck({ checked, label, onChange, className }: { checked: boolean; label: string; onChange: (next: boolean) => void; className?: string }): ReactNode {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 self-start text-[13px] font-medium text-ink", className)}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 cursor-pointer rounded accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
      {label}
    </label>
  );
}
