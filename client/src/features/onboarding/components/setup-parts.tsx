"use client";

import { type ReactNode } from "react";

export function FieldError({ children }: { readonly children?: string | null }): ReactNode {
  return children ? (
    <p role="alert" className="text-xs text-destructive">
      {children}
    </p>
  ) : null;
}

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
export const VIDEO_TYPES = "video/mp4,video/quicktime,video/webm";
