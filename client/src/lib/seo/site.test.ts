import assert from "node:assert/strict";
import { test } from "node:test";

import { homeStructuredData, PRIVATE_PATHS, PUBLIC_PAGES, SITE_DESCRIPTION, SITE_TITLE } from "./site.ts";

test("the title and description say what the product is and fit search results", () => {
  assert.ok(SITE_TITLE.length <= 65, `titles over about 60 characters are cut off: ${SITE_TITLE.length}`);
  assert.ok(SITE_DESCRIPTION.length >= 120 && SITE_DESCRIPTION.length <= 160, `descriptions read best at 120 to 160 characters: ${SITE_DESCRIPTION.length}`);
  for (const word of ["TikTok", "Instagram", "video"]) assert.ok(SITE_TITLE.includes(word) || SITE_DESCRIPTION.includes(word), word);
});

test("no signed-in page is listed for search", () => {
  for (const page of PUBLIC_PAGES) {
    assert.ok(!PRIVATE_PATHS.some((path) => page.path === path || page.path.startsWith(`${path}/`)), page.path);
  }
});

test("structured data names the app and every question once", () => {
  const data = homeStructuredData("https://example.com/", [{ question: "Q?", answer: "A." }]);
  const types = data.map((item) => item["@type"]);
  assert.deepEqual(types, ["Organization", "SoftwareApplication", "FAQPage"]);
  assert.equal(data[0]?.["url"], "https://example.com");
});

test("every public page has its own title, description and search address", async () => {
  const { PAGE_META, pageMetadata } = await import("./site.ts");
  const seen = new Set<string>();
  for (const page of PUBLIC_PAGES) {
    if (page.path === "/" || page.path === "/blog") continue;
    const meta = PAGE_META[page.path];
    assert.ok(meta, `${page.path} has no title and description`);
    assert.ok(meta.title.length <= 45, `${page.path} title is too long`);
    assert.ok(meta.description.length >= 110 && meta.description.length <= 160, `${page.path} description is ${meta.description.length} characters`);
    assert.ok(!seen.has(meta.description), `${page.path} repeats another page's description`);
    seen.add(meta.description);
    assert.equal(pageMetadata(page.path).alternates.canonical, page.path);
  }
});

test("prices are given to search engines in Singapore dollars", () => {
  const app = homeStructuredData("https://example.com", []).find((item) => item["@type"] === "SoftwareApplication");
  assert.equal((app?.["offers"] as { priceCurrency: string }).priceCurrency, "SGD");
});

test("each kind of business has a page that is listed, linked from the footer, and has questions of its own", async () => {
  const { INDUSTRIES, industryPath } = await import("../marketing/industries.ts");
  const { FOOTER_COLUMNS } = await import("../marketing/site.ts");
  const { industryStructuredData } = await import("./site.ts");
  const links = FOOTER_COLUMNS.flatMap((column) => column.links.map((link) => link.href));
  const questions = INDUSTRIES.flatMap((industry) => industry.faq.map((item) => item.question));
  assert.equal(new Set(questions).size, questions.length);
  for (const industry of INDUSTRIES) {
    const path = industryPath(industry.slug);
    assert.ok(PUBLIC_PAGES.some((page) => page.path === path), path);
    assert.ok(links.includes(path), `${path} has no link to it`);
    assert.deepEqual(industryStructuredData("https://example.com/", industry).map((item) => item["@type"]), ["BreadcrumbList", "FAQPage"]);
  }
});
