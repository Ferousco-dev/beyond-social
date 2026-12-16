/** How the product is described to search engines and link previews, in one place. */
export const SITE_NAME = "Beyond Social";
export const SITE_TITLE = "Beyond Social: AI short video maker for TikTok and Instagram";
export const SITE_DESCRIPTION =
  "Turn one idea into short videos for TikTok and Instagram. We write the script, make the captioned video and post it when your followers are online.";

/** Public pages search engines should list, with how often each changes. */
export const PUBLIC_PAGES: readonly { path: string; changeFrequency: "daily" | "weekly" | "monthly" | "yearly"; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.9 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.8 },
  { path: "/help", changeFrequency: "monthly", priority: 0.6 },
  { path: "/docs", changeFrequency: "monthly", priority: 0.6 },
  { path: "/about", changeFrequency: "yearly", priority: 0.5 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.4 },
  { path: "/security", changeFrequency: "yearly", priority: 0.3 },
  { path: "/careers", changeFrequency: "monthly", priority: 0.3 },
  { path: "/community", changeFrequency: "monthly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.2 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.2 },
];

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
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: "Start free" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
  ];
}
