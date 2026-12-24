"use client";

import { cn } from "@/lib/utils";

import { CAMERA_ART } from "./camera-art";
import { CAMERA_KINDS, type CameraKind } from "./camera-kinds";

/** Who holds the camera: a row of small round drawings, like the looks above it. */
export function CameraPicker({ value, onChange }: { value: CameraKind; onChange: (camera: CameraKind) => void }) {
  return (
    <ul className="-mx-1 flex gap-2 overflow-x-auto py-1 pl-1 pr-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Camera">
      {CAMERA_KINDS.map((kind) => {
        const selected = value === kind.value;
        const { icon: Icon, short } = CAMERA_ART[kind.value];
        return (
          <li key={kind.value || "phone"}>
            <button
              type="button"
              aria-pressed={selected}
              aria-label={kind.label}
              onClick={() => onChange(kind.value)}
              className="group flex w-10 shrink-0 cursor-pointer flex-col items-center gap-1.5 focus-visible:outline-none"
            >
              <span
                className={cn(
                  "flex size-9 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition group-focus-visible:ring-2 group-focus-visible:ring-ink/40",
                  selected ? "bg-primary text-primary-foreground ring-2 ring-primary" : "bg-cloud text-ink-soft ring-1 ring-hairline group-hover:text-ink group-hover:ring-ink-soft",
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <span className={cn("whitespace-nowrap text-[11px]", selected ? "font-medium text-primary" : "text-ink-soft")}>{short}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
