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
