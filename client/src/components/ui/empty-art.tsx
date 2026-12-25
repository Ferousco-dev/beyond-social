import dynamic from "next/dynamic";
import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { type EmptyArtName } from "./empty-drawings";

type EmptyArtProps = { name: EmptyArtName; className?: string };

/** The drawings are 76 kB of paths, so a page fetches them only when it shows one. */
export const EmptyArt = dynamic<EmptyArtProps>(async () => {
  const { ART } = await import("./empty-drawings");
  return function Drawing({ name, className }: EmptyArtProps): ReactNode {
    return <span aria-hidden className={cn("mx-auto block w-full max-w-[220px] [&>svg]:h-auto [&>svg]:w-full", className)} dangerouslySetInnerHTML={{ __html: ART[name] }} />;
  };
});

/** An empty screen: the illustration, what is missing, one line on why, and the one thing to do. */
export function EmptyScreen({
  art,
  title,
  body,
  action,
  className,
}: {
  art: EmptyArtName;
  title: string;
  body: ReactNode;
  action?: ReactNode;
  className?: string;
}): ReactNode {
  return (
    <div className={cn("mx-auto flex w-full max-w-md flex-col items-center px-4 py-12 text-center", className)}>
      <EmptyArt name={art} />
      <h2 className="mt-6 text-base font-semibold tracking-tight text-ink">{title}</h2>
      <div className="mt-1.5 text-sm leading-relaxed text-ink-soft">{body}</div>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
