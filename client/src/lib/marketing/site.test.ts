import assert from "node:assert/strict";
import { test } from "node:test";

import { COMPANY_SITE, FOOTER_COLUMNS, NAV_LINKS } from "./site.ts";

const column = (title: string) => FOOTER_COLUMNS.find((item) => item.title === title);

test("the header links to the blog", () => {
  assert.ok(NAV_LINKS.some((link) => link.label === "Blog" && link.href === "/blog"));
});

test("every Company link in the footer goes to the company's own site", () => {
  const company = column("Company");
  assert.ok(company && company.links.length > 0);
  for (const link of company.links) assert.ok(link.href.startsWith(COMPANY_SITE), `${link.label}: ${link.href}`);
  assert.equal(COMPANY_SITE, "https://beyondwebsg.com");
});

test("the footer has no Community link and keeps Product and Legal", () => {
  const labels = FOOTER_COLUMNS.flatMap((item) => item.links.map((link) => link.label));
  assert.ok(!labels.includes("Community"));
  assert.ok(column("Product"));
  assert.ok(column("Legal"));
});
