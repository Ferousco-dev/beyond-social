import Image from "next/image";
import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The Beyond Social "B" mark, plus the wordmark. The only place the logo is
 * drawn, so a new logo is one change here.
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
  const alt = showWordmark ? "" : "Beyond Social";
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="relative inline-flex h-7 w-6 shrink-0">
        {tone === "white" ? (
          <Image src="/brand/logo-b-white.png" alt={alt} width={338} height={404} className="size-full object-contain" priority />
        ) : (
          <>
            <Image src="/brand/logo-b-navy.png" alt={alt} width={338} height={404} className="size-full object-contain dark:hidden" priority />
            <Image src="/brand/logo-b-white.png" alt="" aria-hidden width={338} height={404} className="hidden size-full object-contain dark:block" priority />
          </>
        )}
      </span>
      {showWordmark ? (
        <span className="text-[17px] font-bold tracking-[-0.02em]">Beyond Social</span>
      ) : null}
    </span>
  );
}
