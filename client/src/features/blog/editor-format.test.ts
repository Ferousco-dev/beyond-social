import assert from "node:assert/strict";
import { test } from "node:test";

import { altFromFile, applyFormat, insertPicture } from "./editor-format.ts";
import { parseMarkdown } from "./markdown.ts";

test("bold and italic wrap the selection, or a placeholder when nothing is selected", () => {
  assert.deepEqual(applyFormat("make this loud", 10, 14, "bold"), { value: "make this **loud**", start: 12, end: 16 });
  const empty = applyFormat("", 0, 0, "italic");
  assert.equal(empty.value, "*slanted words*");
  assert.equal(empty.value.slice(empty.start, empty.end), "slanted words");
});

test("line buttons change every selected line and replace an older marker", () => {
  const text = "intro\nfirst\nsecond\noutro";
  const listed = applyFormat(text, 6, 18, "numbers");
  assert.equal(listed.value, "intro\n1. first\n2. second\noutro");
  assert.equal(applyFormat("## Old", 0, 0, "h3").value, "### Old");
  assert.equal(applyFormat("- item", 2, 2, "quote").value, "> item");
});

test("a link selects its address so it can be typed over", () => {
  const edit = applyFormat("see pricing", 4, 11, "link");
  assert.equal(edit.value, "see [pricing](https://)");
  assert.equal(edit.value.slice(edit.start, edit.end), "https://");
});

test("a picture lands on its own lines and reads back as a picture", () => {
  const src = "/blog/images/0b6c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3.png";
  const edit = insertPicture("Before.After.", 7, src, "a [bad] name");
  assert.equal(edit.value, `Before.\n\n![a bad name](${src})\n\nAfter.`);
  assert.deepEqual(parseMarkdown(edit.value).map((block) => block.t), ["p", "figure", "p"]);
  assert.equal(altFromFile("my-cover_photo.final.PNG"), "my cover photo.final");
});
