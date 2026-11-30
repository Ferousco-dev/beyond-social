import assert from "node:assert/strict";
import test from "node:test";

import { attachmentKey, attachmentProblem, MAX_ATTACHMENT_BYTES, type IdeaAttachment } from "./attachments.ts";

const photo: IdeaAttachment = { mediaId: "a", kind: "image", name: "serum.jpg", bytes: 2_000_000 };

test("photos and videos can be added; anything else is refused with a reason", () => {
  assert.equal(attachmentProblem({ type: "image/jpeg", size: 1000 }, []), null);
  assert.equal(attachmentProblem({ type: "video/mp4", size: 1000 }, []), null);
  assert.equal(attachmentProblem({ type: "audio/mpeg", size: 1000 }, []), "Add a photo or a video.");
  assert.equal(attachmentProblem({ type: "application/pdf", size: 1000 }, []), "Add a photo or a video.");
});

test("an idea carries at most three files, within what our AI reads at once", () => {
  assert.match(attachmentProblem({ type: "image/png", size: 10 }, [photo, photo, photo]) ?? "", /up to 3/u);
  assert.match(attachmentProblem({ type: "video/mp4", size: MAX_ATTACHMENT_BYTES + 1 }, []) ?? "", /under 18 MB/u);
  assert.match(attachmentProblem({ type: "video/mp4", size: MAX_ATTACHMENT_BYTES - 1_000_000 }, [photo]) ?? "", /16 MB left/u);
});

test("a different set of files writes a new script", () => {
  assert.equal(attachmentKey([]), "");
  assert.notEqual(attachmentKey([photo]), attachmentKey([{ ...photo, mediaId: "b" }]));
});
