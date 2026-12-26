import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

function storage(): Storage {
  const kept: Record<string, string> = {};
  const methods = {
    getItem: (key: string) => kept[key] ?? null,
    setItem: (key: string, value: string) => void (kept[key] = value),
    removeItem: (key: string) => void delete kept[key],
  };
  return new Proxy(methods, { ownKeys: () => Object.keys(kept), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }) as unknown as Storage;
}

const { claimBrowser } = await import("./owner.ts");
let local = storage();
let session = storage();

beforeEach(() => {
  local = storage();
  session = storage();
  Object.assign(globalThis, { window: { localStorage: local, sessionStorage: session } });
  claimBrowser("first");
  local.setItem("bs:generate-draft", "{}");
  local.setItem("bs:editor-backup:1", "{}");
  local.setItem("bs:cookie-consent", "yes");
  session.setItem("bs:own-idea", "x");
});

test("the next person to sign in never sees the last person's unfinished work", () => {
  assert.equal(claimBrowser("second"), true);
  assert.equal(local.getItem("bs:generate-draft"), null);
  assert.equal(local.getItem("bs:editor-backup:1"), null);
  assert.equal(session.getItem("bs:own-idea"), null);
  assert.equal(local.getItem("bs:cookie-consent"), "yes");
});

test("the same person signing back in keeps their unfinished work", () => {
  assert.equal(claimBrowser("first"), false);
  assert.equal(local.getItem("bs:generate-draft"), "{}");
});

test("an unknown person changes nothing", () => {
  assert.equal(claimBrowser(""), false);
  assert.equal(local.getItem("bs:generate-draft"), "{}");
});
