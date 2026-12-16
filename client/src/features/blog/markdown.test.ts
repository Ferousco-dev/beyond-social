import assert from "node:assert/strict";
import { test } from "node:test";

import { parseInline, parseMarkdown, plainText, readingMinutes, safeHref, safeImageSrc } from "./markdown.ts";

test("a post reads into headings, paragraphs, lists, quotes, tables and pictures", () => {
  const blocks = parseMarkdown(
    [
      "# Why short videos win",
      "People scroll **fast**, so the *first* second matters.",
      "It keeps going on the next line.",
      "",
      "- Hook early",
      "- Show the product",
      "",
      "1. Write",
      "2. Film",
      "",
      "> Post every day.",
      "",
      "![A creator filming](https://cdn.example/a.png)",
      "",
      "| Platform | Length |",
      "| --- | --- |",
      "| TikTok | 30s |",
      "",
      "### Why short videos win",
      "---",
    ].join("\n"),
  );
  assert.deepEqual(blocks.map((block) => block.t), ["h2", "p", "ul", "ol", "quote", "figure", "table", "h3", "hr"]);
  const [h2, p, , , , , table, h3] = blocks;
  assert.equal(h2?.t === "h2" && h2.id, "why-short-videos-win");
  assert.equal(h3?.t === "h3" && h3.id, "why-short-videos-win-2", "two headings with the same words get different anchors");
  assert.equal(p?.t === "p" && plainText(p.c), "People scroll fast, so the first second matters. It keeps going on the next line.");
  assert.equal(table?.t === "table" && table.rows.length, 1);
});

test("nothing in a post becomes raw HTML", () => {
  const blocks = parseMarkdown('<script type="application/ld+json">\n{"a":1}\n</script>\n\nHello <b>world</b> <img src=x onerror=alert(1)>');
  assert.deepEqual(blocks.map((block) => block.t), ["p"], "script blocks are dropped");
  assert.equal(blocks[0]?.t === "p" && plainText(blocks[0].c), "Hello world ");
});

test("only safe links and pictures survive", () => {
  for (const bad of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "//evil.example", "/\\evil.example", "/a\\b", "vbscript:x"]) {
    assert.equal(safeHref(bad), null, bad);
  }
  for (const good of ["https://beyond.social", "/pricing", "#start", "mailto:hi@example.com"]) {
    assert.equal(safeHref(good), good);
  }
  assert.equal(safeImageSrc("http://plain.example/a.png"), null);
  assert.equal(safeImageSrc("/blog/images/../../etc.png"), null);
  assert.equal(safeImageSrc("/blog/images/0b6c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3.webp"), "/blog/images/0b6c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3.webp");

  const [unsafe] = parseInline("[click](javascript:alert(1))");
  assert.deepEqual(unsafe, { t: "text", v: "click" }, "an unsafe link keeps its words and loses the link");
  const [link] = parseInline("[pricing](/pricing)");
  assert.equal(link?.t, "link");
});

test("reading time counts words, at least one minute", () => {
  assert.equal(readingMinutes("short"), 1);
  assert.equal(readingMinutes(Array.from({ length: 1100 }, () => "word").join(" ")), 5);
});
