import Link from "next/link";
import { type ReactNode } from "react";

import { Logo } from "@/components/brand/logo";

import "@/features/auth/auth.css";

/** Auth pages, laid out like Lumo's: the logo on top and one quiet column in the middle. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bs-auth light-surface">
      <header className="bs-auth-top">
        <Link href="/" aria-label="Beyond Social home" className="inline-flex items-center text-[#0a1a38]">
          <Logo />
        </Link>
      </header>
      <main id="main" className="bs-auth-main">
        <div className="bs-auth-column">{children}</div>
      </main>
    </div>
  );
}
