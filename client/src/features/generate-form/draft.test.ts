import assert from "node:assert/strict";
import { test } from "node:test";

const store = new Map<string, string>();
const storage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
};
Object.assign(globalThis, { window: { localStorage: storage, sessionStorage: storage } });

const { COPY_KEY, clearDraft, draftSummary, restoreDraft, snapshotDraft } = await import("./draft.ts");

test("a pasted video still being watched counts as an unfinished video, so it can be continued", () => {
  store.clear();
  assert.equal(draftSummary(), null);
  store.set(COPY_KEY, JSON.stringify({ url: "https://www.tiktok.com/@a/video/1234567", key: "k" }));
  assert.deepEqual(draftSummary(), { title: "Copying a video" });
});

test("discarding drops the pasted video too, and undo brings it back", () => {
  store.clear();
  store.set(COPY_KEY, "{}");
  const saved = snapshotDraft();
  clearDraft();
  assert.equal(draftSummary(), null);
  restoreDraft(saved);
  assert.deepEqual(draftSummary(), { title: "Copying a video" });
});
