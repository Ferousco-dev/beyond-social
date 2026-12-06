"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Logo } from "@/components/brand/logo";
import { HeaderAuthActions } from "@/features/auth/components/header-auth-actions-lazy";
import { useClientValue } from "@/lib/hooks/use-client-value";
import { useBodyScrollLock } from "@/lib/hooks/use-page-effects";
import { NAV_LINKS } from "@/lib/marketing/site";
import { cn } from "@/lib/utils";

const pastHero = (): boolean => window.scrollY > 120;

function onScroll(changed: () => void): () => void {
  window.addEventListener("scroll", changed, { passive: true });
  return () => window.removeEventListener("scroll", changed);
}

/**
 * The site navigation. It sits transparent over the hero, then becomes a
 * full-width frosted bar along the top once the reader scrolls past it.
 */
export function LandingHeader() {
  const scrolled = useClientValue(pastHero, false, onScroll);
  const [open, setOpen] = useState(false);
  useBodyScrollLock(open);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ease-out motion-reduce:transition-none",
        scrolled ? "border-hairline bg-paper/85 backdrop-blur-xl" : "border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between">
          <Link
            href="/"
            aria-label="Beyond Social home"
            className="inline-flex shrink-0 items-center pointer-coarse:min-h-11"
          >
            <Logo showWordmark />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-0.5 md:flex"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-full px-3.5 py-2 text-sm text-ink-soft transition-colors hover:bg-cloud hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-1.5 md:flex">
            {/* Signed in, this is one link to the dashboard. Inviting someone to
                "Start free" when they already have an account reads as a site
                that does not know who is looking at it. */}
            <HeaderAuthActions compact={false} />
          </div>

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-ink transition-colors pointer-coarse:size-11 hover:bg-cloud md:hidden"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="fixed inset-x-0 top-16 z-50 border-b border-hairline bg-paper p-3 shadow-lg md:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-2xl px-4 py-3 text-base text-ink transition-colors hover:bg-cloud"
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
