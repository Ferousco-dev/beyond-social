"use client";

import { redirect, usePathname } from "next/navigation";

import { needsSetupFirst } from "../setup";

/** Sends an admin who has not set up to setup from every page but the admin pages, which they may need before it. */
export function SetupGate(): null {
  if (needsSetupFirst(usePathname())) redirect("/onboarding");
  return null;
}
