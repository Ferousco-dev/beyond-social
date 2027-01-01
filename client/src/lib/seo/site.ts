import { INDUSTRIES, industryPath, type Industry } from "../marketing/industries.ts";

/** How the product is described to search engines and link previews, in one place. */
export const SITE_NAME = "Beyond Social";
export const SITE_TITLE = "Beyond Social: AI short video maker for TikTok and Instagram";
export const SITE_DESCRIPTION =
  "Turn one idea into short videos for TikTok and Instagram. We write the script, make the captioned video and post it when your followers are online.";

/** Public pages search engines should list, with how often each changes. */
export const PUBLIC_PAGES: readonly { path: string; changeFrequency: "daily" | "weekly" | "monthly" | "yearly"; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.9 },
  ...INDUSTRIES.map(({ slug }) => ({ path: industryPath(slug), changeFrequency: "monthly" as const, priority: 0.9 })),
  { path: "/blog", changeFrequency: "weekly", priority: 0.8 },
  { path: "/help", changeFrequency: "monthly", priority: 0.6 },
  { path: "/docs", changeFrequency: "monthly", priority: 0.6 },
  { path: "/security", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.2 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.2 },
];

/**
 * The title and description each public page shows in search results. Each page
 * also names its own address, so search engines list it as a page of its own
 * and not as a copy of the homepage.
 */
export const PAGE_META: Readonly<Record<string, { readonly title: string; readonly description: string }>> = {
  ...Object.fromEntries(INDUSTRIES.map(({ slug, meta }) => [industryPath(slug), meta])),
  "/pricing": {
    title: "Pricing",
    description: "Start free with credits to try everything. Paid plans in Singapore dollars, by card or PayNow. See how many videos each plan makes.",
  },
  "/help": {
    title: "Help centre",
    description: "Answers about making AI videos with Beyond Social: your face and voice, credits, the editor, and posting to TikTok, Instagram and YouTube.",
  },
  "/docs": {
    title: "Documentation",
    description: "How Beyond Social works, step by step: making a video, your avatar, the editor, posting, credits and your account.",
  },
  "/security": {
    title: "Security",
    description: "How Beyond Social keeps your account, your face and voice recordings and your payments safe, and how to report a security problem.",
  },
  "/privacy": {
    title: "Privacy policy",
    description: "What Beyond Social collects, why, who it is shared with and how long it is kept, including your photos, videos and voice recordings.",
  },
  "/terms": {
    title: "Terms and conditions",
    description: "The terms for using Beyond Social: your account, credits and payments, what you may make, and who owns the videos you create.",
  },
};

/** A public page's metadata: its title, description, own address and link preview. */
export function pageMetadata(path: string): {
  readonly title: string;
  readonly description: string;
  readonly alternates: { readonly canonical: string };
  readonly openGraph: { readonly type: "website"; readonly siteName: string; readonly title: string; readonly description: string; readonly url: string };
} {
  const meta = PAGE_META[path];
  if (!meta) throw new Error(`no page metadata for ${path}`);
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, title: `${meta.title} · ${SITE_NAME}`, description: meta.description, url: path },
  };
}

/** Signed-in and one-time pages that should never appear in search results. */
export const PRIVATE_PATHS: readonly string[] = [
  "/dashboard",
  "/editor",
  "/api",
  "/auth",
  "/verify",
  "/reset-password",
  "/forgot-password",
  "/account-deleted",
  "/welcome",
  "/offline",
  "/blog/preview",
];

/** The questions on a page, in the form search engines read. */
function faqData(faq: readonly { question: string; answer: string }[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })),
  };
}

/** What search engines are told about a page for one kind of business: where it sits on the site, and its questions. */
export function industryStructuredData(siteUrl: string, industry: Industry): readonly Record<string, unknown>[] {
  const url = siteUrl.replace(/\/$/u, "");
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: url },
        { "@type": "ListItem", position: 2, name: industry.name, item: `${url}${industryPath(industry.slug)}` },
      ],
    },
    faqData(industry.faq),
  ];
}

/** What Google is told the product is: the company, the app and the common questions. */
export function homeStructuredData(siteUrl: string, faq: readonly { question: string; answer: string }[]): readonly Record<string, unknown>[] {
  const url = siteUrl.replace(/\/$/u, "");
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url,
      logo: `${url}/icons/apple-touch-icon.png`,
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Web",
      url,
      description: SITE_DESCRIPTION,
      offers: { "@type": "Offer", price: "0", priceCurrency: "SGD", description: "Start free" },
    },
    faqData(faq),
  ];
}
