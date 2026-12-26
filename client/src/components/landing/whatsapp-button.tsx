import { type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { cn } from "@/lib/utils";

/** The team's WhatsApp, +65 8033 0585, from the client's comments (Dec 2026). */
export const WHATSAPP_URL = "https://wa.me/6580330585";

/**
 * A round WhatsApp button fixed to the bottom right. It opens a chat with the
 * team in WhatsApp (the app on phones, WhatsApp Web on computers).
 */
export function WhatsAppButton({ className }: { className?: string }): ReactNode {
  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className={cn("fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-[60] inline-flex size-[3.25rem] items-center justify-center rounded-full bg-[#25d366] text-white shadow-[0_10px_24px_-8px_rgb(7_94_84/0.6)] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#128c7e]", className)}
    >
      <PlatformLogo platform="whatsapp" colour={false} className="size-7" />
    </a>
  );
}
