import assert from "node:assert/strict";
import { test } from "node:test";

import { filledFrom, onlyTheirVoice, withPerson, withSavedVoice, type BoxFile } from "./start-video.ts";
import { rememberVoice, withOwnVoices } from "./whose-voice.ts";

const file = (id: string, kind: BoxFile["kind"], file_kind = "image", group_id: string | null = null) => ({ id, kind, label: id, file_kind, consent_at: "2026-12-01", group_id });
const alvin = file("alvin", "face");
const yx = file("yx", "face");
const spoken = file("voice", "voice", "audio");
const living = file("Living room", "environment", "image", "home");
const files = [alvin, yx, spoken, living];
const ids = (picked: readonly { readonly id: string }[]) => picked.map((item) => item.id).sort();

test("a woman is never given the only voice saved, which is a man's", () => {
  assert.deepEqual(ids(withPerson([living], yx, files)), ["Living room", "yx"]);
  assert.deepEqual(ids(withSavedVoice([living, yx], files)), ["Living room", "yx"]);
  assert.deepEqual(ids(withPerson([living, alvin, spoken], yx, files)), ["Living room", "yx"]);
  assert.deepEqual(ids(filledFrom([yx, spoken, living], files)), ["Living room", "yx"]);
});

test("a voice saved in the same asset as a person is theirs", () => {
  const ada = file("Ada", "face", "image", "home");
  const hers = file("Ada voice", "voice", "audio", "home");
  assert.deepEqual(ids(withPerson([living], ada, [ada, hers, alvin, living])), ["Ada", "Ada voice", "Living room"]);
});

test("a voice picked for someone once comes with them next time, and with nobody else", () => {
  const kept = new Map<string, string>();
  const store = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  rememberVoice([living, alvin, spoken], store);
  const known = withOwnVoices(files, store);
  const [him, her] = known;
  assert.ok(him && her);
  assert.deepEqual(ids(withPerson([living], him, known)), ["Living room", "alvin", "voice"]);
  assert.deepEqual(ids(withPerson([living, him, spoken], her, known)), ["Living room", "yx"]);
});

test("changing the person in the assets sheet leaves the other person's voice behind", () => {
  assert.deepEqual(ids(onlyTheirVoice([living, alvin, spoken], [living, yx, spoken], [living, yx, spoken], files)), ["Living room", "yx"]);
  assert.deepEqual(ids(onlyTheirVoice([living, yx], [living, yx, spoken], [living, yx, spoken], files)), ["Living room", "voice", "yx"], "a voice ticked by hand stays");
  assert.deepEqual(ids(onlyTheirVoice([living, yx], [living, yx], [living, yx, spoken], files)), ["Living room", "yx"], "a voice that came with an asset does not");
});
