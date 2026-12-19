"use client";

import { Activity, AlertTriangle, Coins, Cpu, CreditCard, House, KeyRound, Newspaper, Users } from "@/components/icons";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { type Route } from "next";

const SECTIONS: ReadonlyArray<{ href: Route; label: string; icon: typeof Users }> = [
  { href: "/dashboard/admin" as Route, label: "Home", icon: House },
  { href: "/dashboard/admin/users", label: "Users", icon: Users },
  { href: "/dashboard/admin/pricing" as Route, label: "Pricing", icon: Coins },
  // Revenue is hidden until its costs come from real provider bills; the page is kept for then.
  // { href: "/dashboard/admin/revenue" as Route, label: "Revenue", icon: LineChart },
  { href: "/dashboard/admin/spend" as Route, label: "AI spend", icon: Cpu },
  { href: "/dashboard/admin/packs" as Route, label: "Plans and packs", icon: CreditCard },
  { href: "/dashboard/admin/providers" as Route, label: "Provider keys", icon: KeyRound },
  { href: "/dashboard/admin/alerts" as Route, label: "Alerts", icon: AlertTriangle },
  { href: "/dashboard/admin/monitoring" as Route, label: "Monitoring", icon: Activity },
  { href: "/dashboard/admin/blog" as Route, label: "Blog", icon: Newspaper },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/dashboard/admin" ? pathname === href : pathname.startsWith(href);
}

/** Section nav: a left rail on desktop, a horizontal tab bar down to phone widths. */
export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin sections"
      className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:w-56 lg:shrink-0 lg:self-start lg:overflow-y-auto"
    >
      <div className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0 lg:pb-0">
        {SECTIONS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              // Matches SettingsRail's treatment: a soft fill for the active
              // row rather than an inverted block. The inverted "bg-ink
              // text-canvas" pill this used to be was heavier than every
              // other section nav in the app, so Admin was the one place
              // that looked like a different product.
              className={`inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:w-full ${
                active
                  ? "bg-cloud font-medium text-ink"
                  : "text-ink-soft hover:bg-cloud/60 hover:text-ink"
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
