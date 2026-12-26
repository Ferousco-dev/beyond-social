import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { outOfCredits } from "./out-of-credits.ts";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

test("only a refusal for credits sends someone to get credits", () => {
  assert.equal(outOfCredits({ code: "insufficient_credits" }), true);
  assert.equal(outOfCredits({ code: "rate_limited" }), false);
  assert.equal(outOfCredits({}), false);
  assert.equal(outOfCredits(null), false);
});

test("both paid steps before the script say why they were refused", () => {
  assert.match(read("../generate-form/autofill-actions.ts"), /code: result\.code/u, "writing the script must pass the refusal code on");
  assert.match(read("./watch-reference.ts"), /failed\(started\.message, started\.code\)/u, "watching the reference must pass the refusal code on");
});

test("out of credits on the script page shows a way to credits, not Try again", () => {
  const page = read("./components/check-page.tsx");
  assert.match(page, /setShort\(outOfCredits\(written\)\)/u);
  assert.match(page, /short \? \(\s*<Link href="\/dashboard\/settings\/billing"/u);
});
