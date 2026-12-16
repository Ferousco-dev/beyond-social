"use client";

import { PaidButton } from "@/components/billing/paid-button";

import { type WatchProposal } from "../../hooks/use-assistant";

const button =
  "min-h-9 cursor-pointer rounded-full px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50";

/** Watching a clip costs credits, so the assistant asks first and shows the price. */
export function WatchCard({ proposal, onWatch, onDismiss }: { readonly proposal: WatchProposal; readonly onWatch: () => void; readonly onDismiss: () => void }) {
  if (proposal.state === "dismissed" || proposal.state === "done") return null;
  return (
    <div className="w-full max-w-[90%] rounded-2xl border border-hairline p-3">
      <p className="text-sm text-ink">I need to watch this clip first.</p>
      <div className="mt-2 flex gap-2">
        <PaidButton
          action="editor_watch"
          label="Watch it"
          busy={proposal.state === "working"}
          busyLabel="Watching…"
          onClick={onWatch}
          className={`${button} bg-primary text-primary-foreground hover:opacity-90`}
        />
        <button type="button" onClick={onDismiss} disabled={proposal.state === "working"} className={`${button} text-ink-soft hover:text-ink`}>
          Not now
        </button>
      </div>
    </div>
  );
}
