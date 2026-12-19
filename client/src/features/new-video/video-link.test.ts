import assert from "node:assert/strict";
import { test } from "node:test";

import { videoLinkProblem } from "./video-link.ts";

test("real video links pass", () => {
  for (const link of ["https://www.tiktok.com/@a/video/123", "vm.tiktok.com/ZM123/", "https://www.instagram.com/reel/abc/", "https://youtu.be/abc", "https://m.youtube.com/shorts/abc"]) {
    assert.equal(videoLinkProblem(link), null, link);
  }
});

test("any other text is caught before anything is sent", () => {
  for (const text of ["hello there", "https://example.com/video", "https://www.tiktok.com/", "https://nottiktok.com/x", ""]) {
    assert.notEqual(videoLinkProblem(text), null, text);
  }
});
