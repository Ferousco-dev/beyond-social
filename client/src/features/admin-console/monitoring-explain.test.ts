import assert from "node:assert/strict";
import { test } from "node:test";

import { needsAttention, reasonCounts, reasonFor, wasCharged, whatFailed, type Health } from "./monitoring-explain.ts";

const video = (message: string, at = "2026-12-16T10:00:00Z") => ({ source: "generation", name: "video_generate", message, at });
const post = (message: string) => ({ source: "publishing", name: "tiktok", message, at: "2026-12-16T10:00:00Z" });

test("failures are sorted into plain reasons", () => {
  assert.equal(reasonFor(video("not charged: usage limit reached (five_hour), resets 2026-12-10T20:35:26Z")), "limit");
  assert.equal(reasonFor(video("insufficient credits")), "limit");
  assert.equal(reasonFor(video("provider timeout")), "slow");
  assert.equal(reasonFor(video("kie returned 502")), "service");
  assert.equal(reasonFor(video("rejected by safety filter")), "content");
  assert.equal(reasonFor(video("")), "other");
  assert.equal(reasonFor(post("access token expired")), "reconnect");
  assert.equal(reasonFor(post("publish rejected")), "platform");
});

test("each failure says what it was and whether the customer paid", () => {
  assert.equal(whatFailed(post("x")), "A post to TikTok");
  assert.equal(whatFailed(video("x")), "A video");
  assert.equal(wasCharged(video("not charged: usage limit reached")), false);
  assert.equal(wasCharged(video("provider timeout")), null);
});

test("reasons are counted, most common first", () => {
  assert.deepEqual(reasonCounts([video("usage limit reached"), video("timeout"), video("usage limit reached")]), [
    { reason: "limit", count: 2 },
    { reason: "slow", count: 1 },
  ]);
});

const calm: Health = { servicesDown: [], openAlerts: 0, failures: [], oldestWaitingAt: null, postsFailedToday: 0, now: new Date("2026-12-16T12:00:00Z") };

test("a quiet day needs no attention, even with customers hitting their limits", () => {
  const limits = Array.from({ length: 10 }, () => video("usage limit reached"));
  assert.deepEqual(needsAttention({ ...calm, failures: limits }), []);
});

test("real problems are named in plain words", () => {
  const broken = Array.from({ length: 3 }, () => video("provider timeout"));
  const old = video("provider timeout", "2026-12-14T10:00:00Z");
  const said = needsAttention({
    ...calm,
    servicesDown: ["Making videos"],
    openAlerts: 1,
    failures: [...broken, old],
    oldestWaitingAt: "2026-12-16T11:30:00Z",
    postsFailedToday: 1,
  });
  assert.deepEqual(said, [
    "Making videos is not working",
    "An AI service is running low on credit or refused its key. Check Provider keys.",
    "3 videos failed today because of a problem on our side",
    "Videos have been waiting to start for over 15 minutes",
    "1 post failed to go out today",
  ]);
});
