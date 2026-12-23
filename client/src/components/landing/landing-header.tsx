"use client";

import Link from "next/link";
import { useState } from "react";

import { Logo } from "@/components/brand/logo";
import { Menu, X } from "@/components/icons";
import { HeaderAuthActions } from "@/features/auth/components/header-auth-actions-lazy";
import { ThemeSwitch } from "@/features/settings/components/theme-switch";
import { useClientValue } from "@/lib/hooks/use-client-value";
import { useBodyScrollLock } from "@/lib/hooks/use-page-effects";
import { NAV_LINKS } from "@/lib/marketing/site";
import { cn } from "@/lib/utils";

const scrolledDown = (): boolean => window.scrollY > 24;

function onScroll(changed: () => void): () => void {
  window.addEventListener("scroll", changed, { passive: true });
  return () => window.removeEventListener("scroll", changed);
}

/**
 * The site navigation. At the top of the page it is a full-width bar; once the
 * reader scrolls it shrinks into a floating bar, narrower and shorter, so it
 * stays in reach without covering the page.
 *
 * `over="sky"` is for the homepage, where the bar starts over the dark hero and
 * so starts with white text. `themeSwitch` is off on pages that are always light.
 */
export function LandingHeader({ over = "page", themeSwitch = true }: { over?: "page" | "sky"; themeSwitch?: boolean }) {
  const scrolled = useClientValue(scrolledDown, false, onScroll);
  const [open, setOpen] = useState(false);
  useBodyScrollLock(open);
  const onSky = over === "sky" && !scrolled && !open;

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-0">
      <div
        data-scrolled={scrolled}
        className={cn(
          "mx-auto flex items-center justify-between transition-[max-width,height,margin,padding,background-color,box-shadow,border-color] duration-300 ease-out motion-reduce:transition-none",
          scrolled
            ? "mt-3 h-14 max-w-4xl rounded-full border border-hairline bg-paper/90 pl-5 pr-2 shadow-[0_10px_30px_-12px_rgb(1_26_87/0.25)] backdrop-blur-xl"
            : "mt-0 h-[4.5rem] max-w-6xl border border-transparent px-2 sm:px-3",
        )}
      >
        <Link href="/" aria-label="Beyond Social home" className="inline-flex shrink-0 items-center pointer-coarse:min-h-11">
          <Logo tone={onSky ? "white" : "auto"} className={onSky ? "text-white" : "text-ink"} />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-0.5 md:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={cn(
                "rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                onSky ? "text-white/80 hover:bg-white/10 hover:text-white" : "text-ink-soft hover:bg-cloud hover:text-ink",
              )}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className={cn("hidden items-center gap-1.5 md:flex", onSky && "header-on-sky")}>
          {themeSwitch ? <ThemeSwitch /> : null}
          <HeaderAuthActions compact={false} />
        </div>

        <div className={cn("flex items-center gap-1.5 md:hidden", onSky && "header-on-sky")}>
          {themeSwitch ? <ThemeSwitch /> : null}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          className={cn(
            "inline-flex size-11 cursor-pointer items-center justify-center rounded-full border transition-colors",
            onSky ? "border-white/25 bg-white/10 text-white hover:bg-white/20" : "border-hairline bg-paper text-ink hover:bg-cloud",
          )}
        >
          {open ? <X className="size-5" strokeWidth={2} /> : <Menu className="size-5" strokeWidth={2} />}
        </button>
        </div>
      </div>

      {open ? (
        <div className="mx-auto mt-2 max-w-4xl rounded-3xl border border-hairline bg-paper p-3 shadow-xl md:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-2xl px-4 py-3 text-base font-medium text-ink transition-colors hover:bg-cloud"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-2 flex flex-col gap-2 border-t border-hairline pt-3">
            <HeaderAuthActions stacked onNavigate={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
    </header>
  );
}
