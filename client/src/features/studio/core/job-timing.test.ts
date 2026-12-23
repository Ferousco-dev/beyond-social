import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { EDITOR_JOB_WAIT_MS } from "./job-timing.ts";

const processor = readFileSync(new URL("../../../../../server/internal/transform/processor.go", import.meta.url), "utf8");
const panels = new URL("../components/panels/", import.meta.url);

function serverMaxJobAgeMs(): number {
  const match = /maxJobAge\s*=\s*(\d+)\s*\*\s*time\.(Minute|Second)/u.exec(processor);
  assert.ok(match, "maxJobAge not found in processor.go");
  return Number(match[1]) * (match[2] === "Minute" ? 60_000 : 1_000);
}

test("the editor never gives up on music, a voiceover or a scene the server is still making", () => {
  assert.ok(
    EDITOR_JOB_WAIT_MS > serverMaxJobAgeMs(),
    `the editor waits ${EDITOR_JOB_WAIT_MS} ms but the server makes a job for up to ${serverMaxJobAgeMs()} ms`,
  );
});

test("music, voiceover and AI scenes all wait with that shared limit", () => {
  for (const file of ["make-music.tsx", "make-voiceover.tsx", "../../hooks/use-assistant.ts"]) {
    const source = readFileSync(new URL(file, panels), "utf8");
    assert.match(source, /timeoutMs:\s*EDITOR_JOB_WAIT_MS/u, `${file} must wait with EDITOR_JOB_WAIT_MS`);
  }
});
