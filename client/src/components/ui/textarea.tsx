import { type TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/** A several-line text box with the same thin look and quiet focus as Input. */
export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "field-sizing-content flex min-h-24 w-full resize-none rounded-lg border border-input bg-card px-3.5 py-3 text-sm text-foreground shadow-sm transition-colors",
        "placeholder:text-muted-foreground",
        "focus-visible:border-ink/30 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/5",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
