"use client";

import { useState, type ReactNode } from "react";

import { claimBrowser } from "./owner";

/** Runs while rendering, ahead of the page below it, so no screen reads another person's work first. */
export function BrowserOwner({ userId }: { readonly userId: string }): ReactNode {
  useState(() => typeof window !== "undefined" && claimBrowser(userId));
  return null;
}
