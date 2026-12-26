import { type ReactNode } from "react";

const ROWS = 4;

/** The page's shape while the script is written, so the lines land where they were drawn. */
export function CheckShapes(): ReactNode {
  return (
    <div aria-hidden className="animate-pulse motion-reduce:animate-none">
      <div className="mb-4 flex h-14 items-center justify-between">
        <span className="h-14 w-44 rounded-full bg-cloud" />
        <span className="h-10 w-40 rounded-full bg-cloud" />
      </div>
      <ol className="divide-y divide-hairline rounded-3xl border border-hairline">
        {Array.from({ length: ROWS }, (_, row) => (
          <li key={row} className="flex gap-4 p-4">
            <span className="h-24 w-[54px] shrink-0 rounded-xl bg-ink/10" />
            <span className="flex flex-1 flex-col gap-3 pt-1">
              <span className="h-4 w-11/12 rounded-full bg-ink/10" />
              <span className="h-4 w-2/3 rounded-full bg-ink/10" />
              <span className="mt-1 h-3 w-1/2 rounded-full bg-ink/10" />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
