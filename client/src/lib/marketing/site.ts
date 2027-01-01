import { INDUSTRIES, industryPath } from "./industries.ts";
import type { FooterColumn, NavLink } from "./types.ts";

/** The company behind Beyond Social. Its own site holds the About, Careers and Contact pages. */
export const COMPANY_SITE = "https://beyondwebsg.com";

export const NAV_LINKS: readonly NavLink[] = [
  { label: "Features", href: "/#features" },
  { label: "How it works", href: "/#how" },
  { label: "Pricing", href: "/pricing" },
  { label: "Blog", href: "/blog" },
  { label: "FAQ", href: "/#faq" },
];

export const PLATFORMS: readonly string[] = ["TikTok", "Instagram", "YouTube"];

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
      { label: "How it works", href: "/#how" },
      { label: "Pricing", href: "/pricing" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
  {
    title: "Made for",
    links: INDUSTRIES.map(({ name, slug }) => ({ label: name, href: industryPath(slug) })),
  },
  {
    title: "Company",
    links: [
      { label: "About", href: COMPANY_SITE },
      { label: "Careers", href: COMPANY_SITE },
      { label: "Contact", href: COMPANY_SITE },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Blog", href: "/blog" },
      { label: "Documentation", href: "/docs" },
      { label: "Help centre", href: "/help" },
      { label: "Status", href: "/status" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Security", href: "/security" },
    ],
  },
];

/**
 * Social profiles. These point at the handles reserved for the product; update
 * each URL as the account goes live.
 */
/**
 * Our own social accounts.
 *
 * Empty on purpose. This previously listed `@beyondsocial` on four platforms,
 * none of which we own: those links sent people to strangers' profiles or to
 * nothing. Add the real handles here and the icons return automatically.
 */
export const SOCIAL_LINKS: readonly NavLink[] = [];
