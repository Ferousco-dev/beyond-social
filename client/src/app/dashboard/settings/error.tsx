"use client";

import { ErrorState } from "@/components/ui/error-state";
import { useReportError } from "@/lib/hooks/use-page-effects";

/**
 * Route boundary for the settings section.
 *
 * Settings had none of its own, so a failure reading a connection or a voice
 * profile bubbled to the dashboard boundary and replaced the whole shell,
 * losing the section rail with it. Caught here, the rail stays and the reader
 * can move to another section rather than starting over.
 *
 * The impact line matters more here than elsewhere: these pages are where
 * someone's account, billing and connected platforms live, and a bare failure
 * on that screen reads as "something happened to my account".
 */
export default function SettingsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportError(error);

  return (
    <div className="mt-6 lg:mt-8">
      <ErrorState
        title="This setting did not load"
        impact="Nothing changed. Your account, credits and connected platforms are safe. Only this panel did not open."
        action={{ label: "Try again", onClick: reset }}
        secondary={{ label: "All settings", href: "/dashboard/settings" }}
      />
    </div>
  );
}
