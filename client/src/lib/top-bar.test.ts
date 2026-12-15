import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/*
 * The owner asked for less on screen (14 Dec 2026): the app's top bar holds the
 * menu, the workspace name, the theme switch and, on phones, search. Anything
 * else goes in the account menu.
 */
const MOST_CONTROLS = 4;

export function topBarControls(source: string): number {
  const header = /<header\b[\s\S]*?<\/header>/u.exec(source)?.[0] ?? "";
  const plain = header.match(/<(button|a|Link)\b/gu) ?? [];
  const named = header.match(/<[A-Z]\w*(Button|Switch|Menu|Toggle)\b/gu) ?? [];
  return plain.length + named.length;
}

test("the app top bar stays short", () => {
  const shell = readFileSync(new URL("../features/dashboard/components/dashboard-shell.tsx", import.meta.url), "utf8");
  assert.ok(topBarControls(shell) <= MOST_CONTROLS, `the top bar has ${topBarControls(shell)} controls; at most ${MOST_CONTROLS}. Put extras in the account menu.`);
});

test("the count sees the extras that crowded it before", () => {
  const crowded = `<header><button/><WorkspaceMenu/><a href="wa"/><ThemeSwitch/><TourButton/><button/></header>`;
  assert.equal(topBarControls(crowded), 6);
});
