import Image from "next/image";
import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The Beyond Social logo: the "B" mark stands in for the first letter of the
 * name, so it reads "Beyond Social" with the mark as its B. Alone, the mark is
 * drawn larger. The only place the logo is drawn, so a new logo is one change here.
 *
 * `tone="auto"` is navy on light surfaces and white in dark mode. `tone="white"`
 * is for dark backgrounds that sit inside a light page, such as the homepage sky.
 */
export function Logo({
  className,
  showWordmark = true,
  tone = "auto",
}: {
  className?: string;
  showWordmark?: boolean;
  tone?: "auto" | "white";
}): ReactNode {
  const mark = (
    <>
      {tone === "white" ? (
        <Image src="/brand/logo-b-white.png" alt="" aria-hidden width={338} height={404} className="size-full object-contain" priority />
      ) : (
        <>
          <Image src="/brand/logo-b-navy.png" alt="" aria-hidden width={338} height={404} className="size-full object-contain dark:hidden" priority />
          <Image src="/brand/logo-b-white.png" alt="" aria-hidden width={338} height={404} className="hidden size-full object-contain dark:block" priority />
        </>
      )}
    </>
  );

  if (!showWordmark) {
    return (
      <span role="img" aria-label="Beyond Social" className={cn("relative inline-flex h-7 w-6 shrink-0", className)}>
        {mark}
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-baseline text-[19px] font-medium leading-none tracking-[-0.02em]", className)}>
      <span className="sr-only">Beyond Social</span>
      <span aria-hidden className="relative mr-[0.03em] inline-flex h-[0.74em] w-[0.62em] shrink-0 self-baseline">
        {mark}
      </span>
      <span aria-hidden>eyond Social</span>
    </span>
  );
}
