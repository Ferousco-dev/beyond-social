import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { secondTry } from "./second-try.ts";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const BUSY = { ok: false, message: "we could not fill it in right now; you were not charged", code: "provider_unavailable" } as const;

test("a script the AI did not answer is asked for once more", async () => {
  const answers: readonly ({ readonly ok: boolean; readonly code?: string })[] = [BUSY, { ok: true }];
  let asked = 0;
  const result = await secondTry(async () => answers[asked++] ?? BUSY);
  assert.equal(result.ok, true);
  assert.equal(asked, 2);
});

test("a script that came back is not asked for again", async () => {
  let asked = 0;
  await secondTry(async () => {
    asked += 1;
    return { ok: true };
  });
  assert.equal(asked, 1);
});

test("a refusal that trying again cannot fix is shown at once", async () => {
  for (const code of ["insufficient_credits", "too_many_requests", "invalid_request", undefined]) {
    let asked = 0;
    const result = await secondTry(async () => {
      asked += 1;
      return { ok: false, ...(code ? { code } : {}) };
    });
    assert.equal(asked, 1, `${code ?? "no code"} must not be asked twice`);
    assert.equal(result.ok, false);
  }
});

test("the AI is never asked a third time", async () => {
  let asked = 0;
  const result = await secondTry(async () => {
    asked += 1;
    return BUSY;
  });
  assert.equal(asked, 2);
  assert.equal(result.ok, false);
});

test("the script page writes the script through the second try", () => {
  assert.match(read("./write-script.ts"), /await secondTry\(\(\) => autofillVideo\(/u);
});
