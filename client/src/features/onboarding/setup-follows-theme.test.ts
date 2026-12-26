import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

test("adding a property or yourself from the dashboard follows dark mode", () => {
  const setup = read("./components/video-setup.tsx");
  assert.doesNotMatch(setup, /light-surface/u, "the screen opened from the dashboard must not be forced light");
  assert.match(setup, /<OptionSheet open title=/u, "it is a pop-up like Import your own, not a page");
  assert.match(setup, /className="bs-auth bs-auth-sheet"/u);
});

test("the setup look has a dark palette, and sign-in keeps the light one", () => {
  const css = read("../auth/auth.css");
  assert.match(css, /\.dark \.bs-auth:not\(\.light-surface\)\s*\{[^}]*--a-bg:/u);
  assert.match(read("../../app/(auth)/layout.tsx"), /bs-auth light-surface/u);
  assert.match(read("../../app/onboarding/page.tsx"), /bs-auth light-surface/u);
});
