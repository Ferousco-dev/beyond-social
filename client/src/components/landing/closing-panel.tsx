import Link from "next/link";
import { type ReactNode } from "react";

import { Logo } from "@/components/brand/logo";
import { PlatformLogo } from "@/components/brand/platform-logo";
import { InstagramIcon, TikTokIcon, XIcon, YouTubeIcon } from "@/components/brand/social-icons";
import { ArrowRight } from "@/components/icons";
import { CLOSING, FOOTER_TAGLINE } from "@/lib/marketing/landing";
import { FOOTER_COLUMNS, SOCIAL_LINKS } from "@/lib/marketing/site";

import { Reveal } from "./reveal";
import { WHATSAPP_URL, WhatsAppButton } from "./whatsapp-button";

const ICONS: Record<string, (props: { className?: string }) => ReactNode> = {
  TikTok: TikTokIcon,
  Instagram: InstagramIcon,
  YouTube: YouTubeIcon,
  X: XIcon,
};

/**
 * The closing call to action and the footer, on every public page.
 *
 * The call to action follows the client's reference: a deep navy to blue card,
 * a small label, one strong line, one short sentence and a clear button. The
 * card fades into soft clouds at the bottom. The footer is a blue card like
 * Lumo's: labelled columns, a line under the logo that says what the product is
 * in the words people search for, and the name large over the clouds.
 */
export function ClosingPanel(): ReactNode {
  const year = new Date().getFullYear();

  return (
    <section aria-label="Get started" className="relative mt-28 sm:mt-36">
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-6">
        <Reveal>
          <div className="relative isolate overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#011a57_0%,#0a3aa8_55%,#2f74ee_100%)] px-6 py-16 text-center shadow-[0_40px_80px_-40px_rgb(1_15_54/0.7)] sm:px-12 sm:py-20">
            <div aria-hidden className="bs-cta-clouds absolute inset-x-0 bottom-0 -z-10 h-3/4" />
            <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-[#8fb8ff]">{CLOSING.eyebrow}</p>
            <h2 className="mx-auto mt-4 max-w-[18ch] text-balance text-[2.2rem] font-bold leading-[1.05] tracking-[-0.04em] text-white sm:text-5xl">
              {CLOSING.title}
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-pretty text-[16px] font-medium leading-relaxed text-white/75">{CLOSING.lede}</p>

            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="home-btn-white w-full sm:w-auto">
                Start creating free <ArrowRight className="size-4" strokeWidth={2.2} />
              </Link>
              <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="home-btn-glass w-full sm:w-auto">
                <PlatformLogo platform="whatsapp" colour={false} className="size-[18px]" /> Chat with us
              </a>
            </div>
          </div>
        </Reveal>
      </div>

      <footer className="mt-16 px-2 pb-2 sm:mt-20 sm:px-3 sm:pb-3">
        <div className="bs-footer relative isolate overflow-hidden rounded-[28px] text-white">
          <div className="relative mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-6 pb-10 pt-12 sm:px-10 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
            <div className="col-span-2 flex flex-col items-start lg:col-span-1">
              <Link href="/" aria-label="Beyond Social home" className="inline-flex items-center rounded-full bg-white px-4 py-2 text-[#011a57] pointer-coarse:min-h-11">
                <Logo />
              </Link>
              <p className="mt-5 max-w-xs text-[14px] leading-relaxed text-white/80">{FOOTER_TAGLINE}</p>
              {SOCIAL_LINKS.length > 0 ? (
                <ul className="mt-5 flex items-center gap-2">
                  {SOCIAL_LINKS.map((social) => {
                    const Icon = ICONS[social.label];
                    return (
                      <li key={social.label}>
                        <a
                          href={social.href}
                          target="_blank"
                          rel="noreferrer noopener"
                          aria-label={social.label}
                          className="inline-flex size-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                        >
                          {Icon ? <Icon className="size-4" /> : null}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>

            {FOOTER_COLUMNS.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <h3 className="inline-flex rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-[#011a57]">{column.title}</h3>
                <ul className="mt-3 flex flex-col">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <a href={link.href} className="inline-flex min-h-9 items-center text-[15px] font-medium text-white/90 transition-colors hover:text-white">
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          <p className="relative mx-6 mb-2 w-fit rounded-full bg-[#011a57] px-3 py-1 text-[11.5px] font-semibold text-white sm:absolute sm:bottom-3 sm:left-3 sm:z-10 sm:m-0">© {year} Beyond Social</p>
          <div aria-hidden className="relative h-[clamp(7rem,17vw,15rem)]">
            <div className="bs-footer-clouds absolute inset-0" />
            <p className="pointer-events-none absolute inset-x-0 -bottom-[0.14em] select-none whitespace-nowrap text-center text-[15vw] font-black leading-none tracking-[-0.06em] text-[#f6f3ec]">
              Beyond Social
            </p>
          </div>
        </div>
      </footer>
      <WhatsAppButton />
    </section>
  );
}
