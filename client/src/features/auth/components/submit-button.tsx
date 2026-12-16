import { type ReactNode } from "react";

import { Button, type ButtonProps } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useClientValue } from "@/lib/hooks/use-client-value";

/**
 * Stays disabled until the page's script is running. Before that, pressing it
 * would make the browser send the form by itself instead of our handler.
 */
export function SubmitButton({
  pending,
  disabled,
  children,
  ...props
}: ButtonProps & { pending?: boolean; children: ReactNode }) {
  const ready = useClientValue(() => true, false);
  return (
    <Button type="submit" disabled={pending || !ready || disabled} aria-busy={pending} {...props}>
      {pending ? <Spinner className="size-4" /> : null}
      {children}
    </Button>
  );
}
