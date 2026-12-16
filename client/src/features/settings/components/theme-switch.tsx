"use client";

import { type ReactNode } from "react";

import { Moon, Sun } from "@/components/icons";
import { useClientValue } from "@/lib/hooks/use-client-value";
import { applyTheme, writeTheme } from "@/lib/theme-client";

const isDark = (): boolean => document.documentElement.classList.contains("dark");

/** Follows the page's dark class, so this and the three-way picker in the account menu always agree. */
function watchTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/**
 * The top bar's one-click theme switch: light to dark and back. The account
 * menu keeps the full choice, including following the device.
 */
export function ThemeSwitch(): ReactNode {
  const dark = useClientValue(isDark, false, watchTheme);
  const next = dark ? "light" : "dark";

  function flip(): void {
    applyTheme(next);
    writeTheme(next);
  }

  return (
    <button
      type="button"
      onClick={flip}
      title={dark ? "Light mode" : "Dark mode"}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors pointer-coarse:size-11 hover:bg-cloud hover:text-ink focus-visible:outline-2 focus-visible:outline-ring"
    >
      {dark ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
    </button>
  );
}
