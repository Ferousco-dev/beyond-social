import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../../../", import.meta.url);

const VERCEL_FOR_RENDER: Readonly<Record<string, string>> = {
  frankfurt: "fra1",
  singapore: "sin1",
  oregon: "pdx1",
  ohio: "cle1",
  virginia: "iad1",
};

function apiRegion(): string {
  const blueprint = readFileSync(new URL("render.yaml", root), "utf8");
  const region = /^\s*region:\s*(\w+)/mu.exec(blueprint)?.[1];
  assert.ok(region, "render.yaml names no region");
  return region;
}

function vercelRegions(file: string): readonly string[] {
  const config = JSON.parse(readFileSync(new URL(file, root), "utf8")) as { regions?: readonly string[] };
  return config.regions ?? [];
}

test("the website's server code runs next to the API", () => {
  const want = VERCEL_FOR_RENDER[apiRegion()];
  assert.ok(want, `no Vercel region known for Render region ${apiRegion()}`);
  for (const file of ["vercel.json", "client/vercel.json"]) {
    assert.deepEqual(vercelRegions(file), [want], `${file} must run in ${want}, next to the API`);
  }
});
