import Link from "next/link";

import { FIX_NAME, type Fix } from "../fix";
import { needsConsent } from "../types";
import type { ShownAsset } from "../use-asset-library";

/** Says which file a video was refused for, and goes back to that video once it is changed. */
export function FixBar({ fix, replacement }: { fix: Fix; replacement: ShownAsset | undefined }) {
  const waiting = replacement !== undefined && needsConsent(replacement.kind) && replacement.consent_at === null;
  const ready = replacement !== undefined && !waiting;
  const name = FIX_NAME[fix.fix];
  return (
    <div role="status" className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline bg-paper px-4 py-3 text-sm font-medium text-ink shadow-card">
      {ready ? `Your new ${name} is in.` : waiting ? `Tick the box in People to use the new ${name}.` : `The ${name} was not accepted. Add another one.`}
      <Link href={`/editor/${fix.project}`} className={ready ? "btn btn-primary btn-md" : "btn btn-secondary btn-md"}>
        Back to your video
      </Link>
    </div>
  );
}
