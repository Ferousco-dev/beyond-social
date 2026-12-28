import { type ReactNode } from "react";

import { type CameraKind } from "@/features/generate-form/camera-kinds";
import { cn } from "@/lib/utils";

interface Way {
  readonly camera: CameraKind;
  readonly name: string;
}

const LIKE_THE_VIDEO: Way = { camera: "", name: "Like the video" };
const WAYS: readonly Way[] = [
  { camera: "selfie", name: "Selfie" },
  { camera: "friend", name: "Friend filming" },
];

/** Who holds the phone, from the first frame to the last, where the person is seen. A video that copies another can keep that one's way. */
export function FilmingPick({ value, copying, onChange }: { value: CameraKind; copying: boolean; onChange: (camera: CameraKind) => void }): ReactNode {
  return (
    <div role="radiogroup" aria-label="Who is filming" className="inline-flex rounded-full bg-cloud p-1">
      {(copying ? [LIKE_THE_VIDEO, ...WAYS] : WAYS).map((way) => {
        const on = value === way.camera;
        return (
          <button
            key={way.name}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(way.camera)}
            className={cn("h-9 cursor-pointer rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary", on ? "bg-paper text-ink shadow-sm" : "text-ink-soft hover:text-ink")}
          >
            {way.name}
          </button>
        );
      })}
    </div>
  );
}
