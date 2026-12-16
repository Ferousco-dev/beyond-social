"use client";

import { TriangleAlert } from "@/components/icons";
import { type ComponentType, type ReactNode } from "react";

import { StatePanel, type StateAction } from "@/components/ui/empty-state";

/**
 * The error half of the shared state shape. Same three questions as
 * `EmptyState`. People are told what happened and what to do; internal ids go
 * to the admin alerts, never on screen.
 */

export interface ErrorStateProps {
  readonly title: string;
  /** What it cost the user. Stated even when the answer is "nothing". */
  readonly impact: ReactNode;
  /** The one thing to do next. */
  readonly action?: StateAction;
  readonly secondary?: StateAction;
  readonly icon?: ComponentType<{ className?: string }>;
  readonly className?: string;
}

export function ErrorState({
  title,
  impact,
  action,
  secondary,
  icon = TriangleAlert,
  className,
}: ErrorStateProps) {
  return (
    <StatePanel
      tone="error"
      icon={icon}
      title={title}
      body={impact}
      action={action}
      secondary={secondary}
      className={className}
    />
  );
}
