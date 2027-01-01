import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { applyOperations, operationSchema, type Operation } from "./assist.ts";
import { describeProject } from "./describe.ts";
import { addItem } from "./ops.ts";
import { panelTab } from "./panel-tab.ts";
import { scenesOf } from "./scenes.ts";
import { type Item, type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";

const op = (patch: Partial<Operation>): Operation => ({ op: "seek", item_id: "", text: "", at: 0, start: 0, duration: 0, edge: "", volume: 0, color: "", size: 0, y: 0, speed: 0, says: "", on_camera: false, ...patch });
const scene = (id: string, start: number, duration: number): Item => ({ kind: "video", id, start, duration, src: `media/${id}`, trimIn: 0, sourceDuration: 10, volume: 1 });
const two = (): Project => [scene("a", 0, 4), scene("b", 4, 5)].reduce<Project>((project, item) => {
  const added = addItem(project, "video", item);
  return added.ok ? added.value : project;
}, emptyProject());
let n = 0;
const run = (operation: Partial<Operation>, project = two()) => applyOperations(project, [op(operation)], () => `n${(n += 1)}`);
const order = (project: Project): string => scenesOf(project).map((s) => `${s.id}@${s.start}`).join(" ");

test("the chat reorders, deletes, copies and cuts scenes without leaving black gaps", () => {
  assert.equal(order(run({ op: "move_scene", item_id: "b", at: 1 }).project), "b@0 a@5");
  assert.equal(order(run({ op: "delete_item", item_id: "a" }).project), "b@0");
  assert.equal(scenesOf(run({ op: "duplicate_item", item_id: "a" }).project).length, 3);
  assert.equal(order(run({ op: "cut_out", start: 0, duration: 2 }).project), "a@0 b@2");
});

test("the chat sets a transition on every cut, or takes one off", () => {
  const faded = run({ op: "set_transition", text: "Fade" }).project;
  assert.deepEqual(scenesOf(faded).map((s) => s.transition?.type), [undefined, "fade"]);
  assert.equal(scenesOf(run({ op: "set_transition", text: "none", item_id: "b" }, faded).project)[1]?.transition, undefined);
  assert.equal(run({ op: "set_transition", text: "explode" }).failures.length, 1);
});

test("the chat puts a ready-made song under the video and asks for captions", () => {
  const music = run({ op: "add_music", text: "calm" }).project.tracks.find((t) => t.id === "music")?.items[0];
  assert.ok(music?.kind === "audio" && music.src === "/music/shining-stars.mp3" && music.volume < 0.5);
  assert.equal(run({ op: "add_music", text: "a pop hit" }).failures.length, 1);
  assert.deepEqual(run({ op: "make_captions" }).requests, [{ kind: "captions" }]);
});

test("the chat is told each scene's place and where the screen is black", () => {
  const holed = addItem(two(), "video", scene("c", 12, 2));
  assert.ok(holed.ok);
  const state: unknown = JSON.parse(describeProject(holed.value, 0));
  assert.match(JSON.stringify(state), /"scene":3/);
  assert.match(JSON.stringify(state), /"blackGaps":\[\{"start":9,"end":12\}\]/);
});

test("the editor can do everything the server's assistant may ask for", () => {
  const source = readFileSync(new URL("../../../../../server/internal/editor/assist.go", import.meta.url), "utf8");
  const server = [...source.matchAll(/^\tOp\w+\s*= "(\w+)"/gm)].map((match) => match[1]).sort();
  assert.deepEqual([...operationSchema.shape.op.options].sort(), server);
});

test("picking a clip opens its settings, but never takes someone out of a chat", () => {
  assert.equal(panelTab(null, null, false), "ai");
  assert.equal(panelTab(null, "a", false), "inspector");
  assert.equal(panelTab({ tab: "ai", selection: "a" }, "a", false), "ai");
  assert.equal(panelTab({ tab: "ai", selection: "a" }, "b", false), "inspector");
  assert.equal(panelTab({ tab: "ai", selection: "a" }, "b", true), "ai");
  assert.equal(panelTab(null, "b", true), "ai");
});
