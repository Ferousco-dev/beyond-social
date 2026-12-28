import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { type BoxIdea } from "../ideas";
import { isStarter, starters } from "../starters";

/** Ready-made requests to press instead of typing from nothing. They step aside once the words are the person's own. */
export function StarterRow({ wish, property, onUse }: { wish: string; property: string; onUse: (idea: BoxIdea) => void }): ReactNode {
  if (!isStarter(wish, property)) return null;
  return (
    <div role="group" aria-label="Ideas to start from" className="flex flex-wrap gap-2">
      {starters(property).map((starter) => {
        const on = starter.wish === wish;
        return (
          <button
            key={starter.label}
            type="button"
            aria-pressed={on}
            onClick={() => onUse(starter)}
            className={cn("h-9 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", on ? "border-primary bg-primary text-primary-foreground" : "border-hairline bg-paper text-ink hover:border-ink/20 hover:bg-cloud")}
          >
            {starter.label}
          </button>
        );
      })}
    </div>
  );
}
