"use client";

import { type ReactNode } from "react";

/** The bar on top of sign-up and setup. Creating the account was the first of the four. */
export function SetupProgress({ at }: { readonly at: 1 | 2 | 3 | 4 }): ReactNode {
  return (
    <div className="bs-onb-progress" role="img" aria-label={`Step ${at} of 4`}>
      {[1, 2, 3, 4].map((step) => (
        <span key={step} className={step <= at ? "on" : undefined} />
      ))}
    </div>
  );
}

export function FieldError({ children }: { readonly children?: string | null }): ReactNode {
  return children ? (
    <p role="alert" className="text-xs text-destructive">
      {children}
    </p>
  ) : null;
}

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
export const VIDEO_TYPES = "video/mp4,video/quicktime,video/webm";
