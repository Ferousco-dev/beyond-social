import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

test("Import your own asks for the person's photo as well as their voice", () => {
  const sheet = read("./components/import-sheet.tsx");
  assert.match(sheet, />Your photo</u, "the sheet needs a place for the person's photo");
  assert.match(sheet, /accept="image\/jpeg,image\/png"/u, "a face is a JPG or PNG, as in setup");
  assert.match(sheet, /work\.addFace\(/u);
});

test("a photo added there is saved as the person's face and waits for permission", () => {
  const work = read("./use-import.ts");
  assert.match(work, /fileProblem\("face", file\)/u, "a file that cannot be a face is refused before it uploads");
  assert.match(work, /createLibraryAsset\(\{ kind: "face"/u);
  assert.match(work, /async function agreeFace\(\)/u);
  assert.match(work, /setFacePreview\(URL\.createObjectURL\(file\)\)/u, "a photo just saved has no address yet, so the picked file is shown");
  const sheet = read("./components/import-sheet.tsx");
  assert.match(sheet, /work\.agreeFace\(\)/u, "the photo goes in the video only after the tick");
  assert.match(sheet, /Tick the box to use this photo\./u, "Done must not pass a photo nobody agreed to");
});

test("New Video shows the photo already in the video", () => {
  assert.match(read("./components/video-box.tsx"), /<ImportSheet [^\n]*face=\{picked\.find\(\(item\) => item\.kind === "face"\) \?\? null\}/u);
});

test("Import your own offers the photos and voices already saved in Assets", () => {
  const sheet = read("./components/import-sheet.tsx");
  assert.match(sheet, /faces\.map\(\(saved\) =>/u, "every saved photo of a person can be picked");
  assert.match(sheet, /voices\.map\(\(saved\) =>/u, "every saved voice can be picked");
  assert.match(sheet, /work\.leave\(/u, "a photo added a moment ago steps aside for the saved one");
  assert.match(read("./components/video-box.tsx"), /<ImportSheet [^\n]*faces=\{peopleIn\(files\)\}[^\n]*onPick=\{\(asset\) => setChosen\(withSaved\(picked, asset, files\)\)\}/u);
});
