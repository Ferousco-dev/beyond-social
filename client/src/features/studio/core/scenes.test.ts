import assert from "node:assert/strict";
import { test } from "node:test";

import { addAsset, addItem } from "./ops.ts";
import { closeGaps, cutOut, duplicateClip, gapsIn, insertScene, moveClip, placeScene, removeClip, scenesOf, setSceneSpeed, speedClip, steady, trimClip, type Scene } from "./scenes.ts";
import { type Item, type Project, type Result } from "./types.ts";
import { emptyProject, parseProject } from "./validate.ts";

const scene = (id: string, start: number, duration: number): Scene => ({ kind: "video", id, start, duration, src: `media/${id}`, trimIn: 0, sourceDuration: 10, volume: 1 });
const style = { color: "#ffffff", size: 64, y: 0.6 };
const caption = (id: string, start: number, duration: number): Item => ({ kind: "caption", id, start, duration, text: id, words: [{ text: id, start: 0, end: duration }], style });
const title = (id: string, start: number, duration: number): Item => ({ kind: "text", id, start, duration, text: id, style });

function must(result: Result<Project>): Project {
  assert.ok(result.ok, result.ok ? "" : result.error);
  assert.equal(parseProject(result.value).ok, true, "the edit must leave a project that opens");
  return result.value;
}
const build = (list: readonly (readonly [string, Item])[]): Project => list.reduce((project, [track, item]) => must(addItem(project, track, item)), emptyProject());
const three = (): Project => build([["video", scene("a", 0, 4)], ["video", scene("b", 4, 5)], ["video", scene("c", 9, 3)], ["captions", caption("ca", 1, 2)], ["captions", caption("cb", 5, 2)], ["captions", caption("cc", 10, 1)], ["text", title("tb", 4.5, 3)]]);
const at = (project: Project, id: string): string | undefined => project.tracks.flatMap((t) => t.items).filter((i) => i.id === id).map((i) => `${i.start.toFixed(2)}+${i.duration.toFixed(2)}`)[0];
const order = (project: Project): string => scenesOf(project).map((s) => `${s.id}@${s.start}`).join(" ");

test("deleting a scene leaves no black hole, and its words go with it", () => {
  const project = must(removeClip(three(), "b"));
  assert.equal(order(project), "a@0 c@4");
  assert.equal(at(project, "ca"), "1.00+2.00");
  assert.equal(at(project, "cb"), undefined);
  assert.equal(at(project, "tb"), undefined);
  assert.equal(at(project, "cc"), "5.00+1.00");
});

test("a scene can be dragged past another, both ways, and its words follow", () => {
  const last = must(moveClip(three(), "a", 8.5));
  assert.equal(order(last), "b@0 c@5 a@8");
  assert.equal(at(last, "ca"), "9.00+2.00");
  assert.equal(at(last, "cb"), "1.00+2.00");
  assert.equal(at(last, "tb"), "0.50+3.00");
  assert.equal(order(must(moveClip(three(), "c", 1))), "c@0 a@3 b@7");
  assert.equal(order(must(moveClip(three(), "a", 0.4))), "a@0 b@4 c@9");
  assert.equal(order(must(placeScene(three(), "c", 1))), "a@0 c@4 b@7");
});

test("trimming either edge keeps the scenes joined and the words on the same footage", () => {
  const shorter = must(trimClip(three(), "b", "end", 6));
  assert.equal(order(shorter), "a@0 b@4 c@6");
  assert.equal(at(shorter, "cb"), "5.00+1.00");
  assert.equal(at(shorter, "cc"), "7.00+1.00");
  const later = must(trimClip(three(), "b", "start", 5.5));
  assert.equal(order(later), "a@0 b@4 c@7.5");
  assert.equal(at(later, "cb"), "4.00+1.50");
  assert.equal(at(later, "tb"), "4.00+3.00");
});

test("a scene can be made longer even with another straight after it", () => {
  const longer = must(trimClip(three(), "a", "end", 6));
  assert.equal(order(longer), "a@0 b@6 c@11");
  assert.equal(at(longer, "cb"), "7.00+2.00");
  assert.equal(trimClip(three(), "a", "end", 11).ok, false);
  assert.equal(trimClip(three(), "a", "start", -1).ok, false);
});

test("slowing a scene pushes the rest along and stretches its captions", () => {
  const slow = must(speedClip(three(), "b", 0.5));
  assert.equal(order(slow), "a@0 b@4 c@14");
  assert.equal(at(slow, "cb"), "6.00+4.00");
});

test("one voice over every scene stays put, and so do its captions", () => {
  const voice: Item = { kind: "audio", id: "v", start: 0, duration: 12, src: "media/v", trimIn: 0, sourceDuration: 12, volume: 1 };
  const spoken = must(addAsset(must(addItem(three(), "audio", voice)), { src: "media/v", name: "Voice", kind: "audio", speech: true }));
  for (const project of [must(removeClip(spoken, "a")), must(moveClip(spoken, "a", 9))]) {
    assert.equal(at(project, "v"), "0.00+12.00");
    assert.equal(at(project, "ca"), "1.00+2.00");
    assert.equal(at(project, "cb"), "5.00+2.00");
  }
});

test("black gaps are found and closed", () => {
  const holed = build([["video", scene("a", 1, 4)], ["video", scene("b", 7, 3)], ["captions", caption("cb", 8, 1)]]);
  assert.equal(gapsIn(holed).length, 2);
  const closed = must(closeGaps(holed));
  assert.equal(order(closed), "a@0 b@4");
  assert.equal(at(closed, "cb"), "5.00+1.00");
  assert.equal(gapsIn(closed).length, 0);
});

test("a dropped clip goes in at the nearest cut instead of being refused", () => {
  const project = must(insertScene(three(), scene("n", 0, 2), 4.4));
  assert.equal(order(project), "a@0 n@4 b@6 c@11");
  assert.equal(at(project, "cb"), "7.00+2.00");
});

test("a copied scene follows the first, with its words", () => {
  let n = 0;
  const project = must(duplicateClip(three(), "b", () => `new${(n += 1)}`));
  assert.equal(scenesOf(project).map((s) => s.start).join(), "0,4,9,14");
  assert.equal(at(project, "cc"), "15.00+1.00");
  assert.equal(project.tracks.find((t) => t.kind === "caption")?.items.filter((i) => i.kind === "caption" && i.text === "cb").map((i) => i.start).join(), "5,10");
});

test("a stretch of time is cut out across scenes and inside one", () => {
  assert.equal(order(must(cutOut(three(), 3, 10, () => "x"))), "a@0 c@3");
  const inside = must(cutOut(three(), 5, 7, () => "x"));
  assert.equal(order(inside), "a@0 b@4 x@5 c@7");
  assert.equal(at(inside, "x"), "5.00+2.00");
});

test("while parts are still arriving nothing closes up, so each lands in its own slot", () => {
  const key = "7f3ad2f8-3c0c-4e51-9a53-0d6f6d5e0c11";
  const project: Project = { ...three(), generation: { jobId: key, script: "", state: "running", parts: [{ key, prompt: "", seconds: 4, state: "running" }] } };
  assert.equal(order(must(removeClip(project, "a"))), "b@4 c@9");
});

const speech = (project: Project, ...ids: readonly string[]): Project => ids.reduce((next, id) => must(addAsset(next, { src: `media/${id}`, name: id, kind: "audio", speech: true })), project);
const sound = (id: string, start: number, duration: number): Item => ({ kind: "audio", id, start, duration, src: `media/${id}`, trimIn: 0, sourceDuration: duration, volume: 1 });

test("no edit ever leaves a project that loses a scene when it is opened again", () => {
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const length = (): number => Math.round((0.5 + random() * 8) * 100) / 100;
  for (let run = 0; run < 400; run += 1) {
    let start = 0;
    let project = emptyProject();
    for (const id of ["a", "b", "c", "d"]) {
      const one = scene(id, start, length());
      project = must(addItem(project, "video", one));
      project = must(addItem(project, "captions", caption(`${id}-words`, start + one.duration * 0.1, one.duration * 0.7)));
      if (random() > 0.5) project = must(addItem(project, "text", title(`${id}-title`, start + one.duration * 0.2, one.duration * 0.9 - one.duration * 0.2)));
      start += one.duration;
    }
    project = speech(must(addItem(project, "audio", sound("v", length() / 4, length()))), "v");
    for (let step = 0; step < 5; step += 1) {
      const scenes = scenesOf(project);
      const one = scenes[Math.floor(random() * scenes.length)];
      if (!one) break;
      const edits = [
        () => removeClip(project, one.id),
        () => trimClip(project, one.id, "end", one.start + one.duration * random()),
        () => trimClip(project, one.id, "start", one.start + one.duration * random()),
        () => speedClip(project, one.id, 0.25 + random() * 3.75),
        () => placeScene(project, one.id, Math.floor(random() * 4)),
        () => cutOut(project, random() * 4, 4 + random() * 4, () => `r${run}-${step}-${random()}`),
        () => duplicateClip(project, one.id, () => `n${run}-${step}-${random()}`),
      ];
      const result = edits[Math.floor(random() * edits.length)]?.();
      if (result?.ok) project = must(result);
      assert.equal(gapsIn(project).length, 0);
    }
  }
});

test("a clip added after the last scene leaves the waiting voice and words where they are", () => {
  const waiting = speech(build([["audio", sound("v", 0, 5)], ["captions", caption("cv", 1, 2)], ["text", title("t", 0, 3)]]), "v");
  const project = must(insertScene(waiting, scene("n", 0, 6), 0));
  assert.deepEqual(["n", "v", "cv", "t"].map((id) => at(project, id)), ["0.00+6.00", "0.00+5.00", "1.00+2.00", "0.00+3.00"]);
});

test("moving the speed slider away and back changes nothing, and never cuts a voice", () => {
  const spoken = speech(build([["video", scene("a", 0, 4)], ["video", scene("b", 4, 4)], ["audio", sound("v", 0, 4)], ["captions", caption("cv", 2, 1)], ["text", title("t", 0, 3)]]), "v");
  const slide = steady();
  let project = spoken;
  for (const speed of [1.5, 2, 3, 2]) project = must(slide(project, "a", (before) => speedClip(before, "a", speed)));
  assert.equal(at(project, "v"), "0.00+4.00");
  assert.equal(at(project, "cv"), "2.00+1.00");
  project = must(slide(project, "a", (before) => speedClip(before, "a", 1)));
  assert.deepEqual(["a", "b", "v", "cv", "t"].map((id) => at(project, id)), ["a", "b", "v", "cv", "t"].map((id) => at(spoken, id)));
});

test("captions stay on the voice they write down, wherever that voice ends up", () => {
  const two = speech(build([["video", scene("a", 0, 4)], ["video", scene("b", 4, 6)], ["audio", sound("v1", 0, 6)], ["audio", sound("v2", 6, 4)], ["captions", caption("c2", 7, 2)]]), "v1", "v2");
  const cut = must(removeClip(two, "a"));
  assert.equal(at(cut, "v2"), "6.00+4.00");
  assert.equal(at(cut, "c2"), "7.00+2.00");
  const late = speech(build([["video", scene("a", 0, 4)], ["video", scene("b", 4, 8)], ["audio", sound("v", 1, 9)], ["captions", caption("c", 5, 2)]]), "v");
  const shorter = must(removeClip(late, "a"));
  assert.equal(at(shorter, "v"), "1.00+9.00");
  assert.equal(at(shorter, "c"), "5.00+2.00");
});

test("a title never runs on over a black screen after the last scene", () => {
  const project = build([["video", scene("a", 0, 4)], ["video", scene("b", 4, 4)], ["text", title("t", 0, 8)]]);
  assert.equal(at(must(removeClip(project, "b")), "t"), "0.00+4.00");
});

test("a video that stopped with a part missing is edited like any other", () => {
  const key = "7f3ad2f8-3c0c-4e51-9a53-0d6f6d5e0c11";
  const holed = build([["video", scene("a", 0, 4)], ["video", scene("c", 9, 3)]]);
  const failed: Project = { ...holed, generation: { jobId: key, script: "", state: "failed", parts: [{ key, prompt: "", seconds: 5, state: "failed" }] } };
  assert.equal(gapsIn(failed).length, 1);
  assert.equal(at(must(removeClip(failed, "a")), "c"), "5.00+3.00");
});

test("putting a scene's speed back puts every voice back", () => {
  const project = build([["video", scene("a", 0, 4)], ["video", scene("b", 4, 4)], ["audio", sound("va", 0, 4)], ["audio", sound("vb", 4, 4)]]);
  const back = must(setSceneSpeed(must(setSceneSpeed(project, "a", 2)), "a", 1));
  for (const id of ["a", "b", "va", "vb"]) assert.equal(at(back, id), at(project, id), id);
});

test("a scene moved to the front drops the fade it had from the one before", () => {
  const project = build([["video", scene("a", 0, 4)], ["video", { ...scene("b", 4, 4), transition: { type: "fade", duration: 0.5 } }]]);
  assert.equal(scenesOf(must(placeScene(project, "b", 0)))[0]?.transition, undefined);
});
