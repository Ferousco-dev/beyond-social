import type { Metadata } from "next";

import { Logo } from "@/components/brand/logo";
import { PhoneRecorder } from "@/features/asset-library/phone/phone-recorder";

export const metadata: Metadata = {
  title: "Record your voice",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Opened from the QR code on a computer: records one voice into that account's library. */
export default function RecordPage() {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="px-5 pt-5 text-[#0a1a38]">
        <Logo />
      </header>
      <main id="main" className="mx-auto w-full max-w-md px-5 pb-10 pt-6">
        <PhoneRecorder />
      </main>
    </div>
  );
}
