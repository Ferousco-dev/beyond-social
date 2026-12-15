"use client";

import { type ReactNode } from "react";

import { priceLabel } from "@/features/billing/price-label";
import { usePrice } from "@/features/billing/use-price";

/**
 * A button that spends credits. It always says what it costs, read from the
 * server at this person's rate, and does nothing until the price is known.
 * If the price cannot be read, pressing it reads it again instead of spending.
 */
export function PaidButton({
  action,
  units = 1,
  label,
  busy,
  busyLabel,
  disabled,
  onClick,
  className,
  icon,
}: {
  readonly action: string;
  /** How many of the action's units this press buys, e.g. 2 for a voiceover of 1,500 characters. */
  readonly units?: number;
  readonly label: string;
  readonly busy?: boolean;
  readonly busyLabel?: string;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly className: string;
  readonly icon?: ReactNode;
}) {
  const price = usePrice(action);
  if (busy) {
    return (
      <button type="button" disabled className={className}>
        {icon}
        {busyLabel ?? label}
      </button>
    );
  }
  if (price.state === "unavailable") {
    return (
      <button type="button" onClick={price.retry} className={className}>
        Price unavailable. Try again
      </button>
    );
  }
  return (
    <button type="button" disabled={disabled || price.state === "loading"} onClick={onClick} className={className}>
      {price.state === "ready" ? priceLabel(label, price.credits * units) : label}
    </button>
  );
}
