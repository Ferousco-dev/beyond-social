import assert from "node:assert/strict";
import { test } from "node:test";

import { needsRewrite, valuesFromAnalysis } from "./analysis-values.ts";
import { EMPTY_FORM } from "./types.ts";

const analysis = {
  summary: "A creator shows a three step skincare routine. It ends with a close-up of the serum.",
  hook: "Stop wasting money on skincare.",
  mood: "Upbeat",
  style: "Bright, handheld UGC",
  pacing: "Fast",
  voiceover: "Step one, cleanse. Step two, serum. Step three, moisturise.",
  whyItWorks: "",
  scenes: [
    { visual: "Face wash at the sink", action: "", shot: "", camera: "", presenter: "", says: "", transition: "" },
    { visual: "Serum drop on the cheek", action: "", shot: "", camera: "", presenter: "", says: "", transition: "" },
  ],
  speakers: 1,
  audience: null,
  cameraStyle: "",
  presenterStyle: "",
  filmedBy: "",
  seconds: 20,
} as const;

test("a script that lands fills the empty form from the reference", () => {
  const patch = valuesFromAnalysis(EMPTY_FORM, analysis);
  assert.equal(patch.objective, "A creator shows a three step skincare routine.");
  assert.equal(patch.hook, "Stop wasting money on skincare.");
  assert.match(patch.scenes ?? "", /Scene 1: Face wash at the sink\n\nScene 2: Serum drop/);
  assert.equal(patch.dialogue, analysis.voiceover);
  assert.equal(patch.visualStyle, "Bright, handheld UGC");
  assert.notEqual(patch.cta, "");
});

test("words the person already typed are never overwritten by a late script", () => {
  const typed = { ...EMPTY_FORM, objective: "Sell my serum", hook: "My own opening", visualStyle: "Cinematic", seconds: 30 as const };
  const patch = valuesFromAnalysis(typed, analysis);
  assert.equal(patch.objective, "Sell my serum");
  assert.equal(patch.hook, "My own opening");
  assert.equal(patch.visualStyle, "Cinematic");
  assert.equal(patch.seconds, 30);
});

test("a reference with two speakers suggests a conversation, once", () => {
  const patch = valuesFromAnalysis(EMPTY_FORM, { ...analysis, speakers: 2 });
  assert.equal(patch.speakerMode, "conversation");
  assert.equal(patch.turns?.length, 2);
  assert.equal(valuesFromAnalysis({ ...EMPTY_FORM, speakerMode: "conversation" }, { ...analysis, speakers: 2 }).turns, undefined);
});

test("a long first sentence is cut to a one-line goal", () => {
  const patch = valuesFromAnalysis(EMPTY_FORM, { ...analysis, summary: `${"word ".repeat(60)}end.` });
  assert.ok((patch.objective ?? "").length <= 120);
  assert.match(patch.objective ?? "", /\.\.\.$/);
});

test("a long trending video becomes a short idea, not its whole two-minute script", () => {
  const talky = { ...analysis, voiceover: Array.from({ length: 282 }, (_, i) => `word${i}`).join(" ") };
  const patch = valuesFromAnalysis(EMPTY_FORM, talky);
  assert.ok((patch.idea ?? "").startsWith("My own version of a trending video."), "the idea is filled, so the script can be rewritten from it");
  assert.ok((patch.idea ?? "").includes("It opens with: Stop wasting money on skincare."), "the idea carries the reference's opening");
  assert.ok((patch.seconds ?? 0) <= 15, `a reference makes a short clip, not ${patch.seconds}s`);
  assert.equal(needsRewrite({ ...EMPTY_FORM, ...patch }), true, "words that do not fit the length are rewritten to fit");
});

test("a short reference keeps its words and needs no rewrite", () => {
  const patch = valuesFromAnalysis(EMPTY_FORM, analysis);
  assert.equal(needsRewrite({ ...EMPTY_FORM, ...patch }), false);
});

test("an idea the person typed is kept", () => {
  const patch = valuesFromAnalysis({ ...EMPTY_FORM, idea: "My own serum idea" }, analysis);
  assert.equal(patch.idea, "My own serum idea");
});

test("each scene keeps how the reference films it, so the video model can copy the moves", () => {
  const tour = {
    ...analysis,
    cameraStyle: "steady handheld, close",
    scenes: [{ visual: "Living room", action: "", shot: "medium shot, waist up", camera: "walking backwards ahead of her", presenter: "points at the window.", says: "", transition: "" }],
    referenceMediaId: "30000000-0000-4000-8000-000000000001",
  };
  const patch = valuesFromAnalysis(EMPTY_FORM, tour);
  assert.equal(patch.scenes, "Scene 1: Living room Shot: medium shot, waist up. Camera: walking backwards ahead of her. Presenter: points at the window.");
  assert.match(patch.visualStyle ?? "", /steady handheld, close/);
  assert.equal(patch.referenceMediaId, tour.referenceMediaId);
  assert.equal(patch.referenceSeconds, 20);
});

test("a reference that was not kept leaves the video without one", () => {
  const patch = valuesFromAnalysis(EMPTY_FORM, analysis);
  assert.equal(patch.referenceMediaId, undefined);
});
