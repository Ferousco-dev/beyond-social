import { type ReactNode } from "react";

import { Plus } from "@/components/icons";
import { type FaqItem, LANDING_FAQ } from "@/lib/marketing/landing";

import { WHATSAPP_URL } from "./whatsapp-button";

/**
 * The FAQ, title on the left and questions on the right, as in Lumo. Built on
 * native `details`, so it works without JavaScript and every answer is in the
 * page for search engines; the same items feed the FAQ schema on the homepage.
 */
export function LandingFaq({ items = LANDING_FAQ }: { readonly items?: readonly FaqItem[] }): ReactNode {
  return (
    <section id="faq" aria-labelledby="faq-title" className="mx-auto w-full max-w-6xl scroll-mt-24 px-6 pt-28 sm:pt-36">
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="home-eyebrow">FAQ</p>
          <h2 id="faq-title" className="home-title mt-3 text-4xl sm:text-5xl">
            Questions, answered.
          </h2>
          <p className="mt-4 text-[15px] font-medium text-(--bs-ink-mute)">
            Something else on your mind?{" "}
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="font-bold text-(--bs-blue-deep) underline-offset-4 hover:underline">
              Message us on WhatsApp
            </a>
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          {items.map((item, index) => (
            <details key={item.question} open={index === 0} className="home-card group px-5 transition-shadow open:shadow-[0_18px_40px_-22px_rgb(1_26_87/0.35)] sm:px-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left text-[15.5px] font-bold tracking-[-0.01em] text-(--bs-title) [&::-webkit-details-marker]:hidden">
                <h3>{item.question}</h3>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-(--bs-chip) text-(--bs-title) transition-[transform,background-color] duration-200 group-open:rotate-45 group-open:bg-[#011a57] group-open:text-white motion-reduce:transition-none">
                  <Plus className="size-4" strokeWidth={2} />
                </span>
              </summary>
              <p className="-mt-1 pb-5 pr-10 text-[15px] leading-relaxed text-(--bs-ink-mute)">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
