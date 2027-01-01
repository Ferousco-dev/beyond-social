import { fitWords } from "./captions.ts";
import { endOf, fail, locate, ok, speedOf } from "./find.ts";
import { MUSIC_TRACK_ID } from "./music.ts";
import { addItem, deleteItem, moveItem, setSpeed, splitItem, trimItem } from "./ops.ts";
import { MIN_DURATION, type Item, type Project, type Result } from "./types.ts";
import { speaks } from "./voices.ts";

/**
 * Edits to the scenes on the video track. Scenes play one after another, so
 * taking one out, shortening it or moving it closes the gap it leaves, and the
 * captions, text, pictures and sounds on a scene go wherever it goes. A voice
 * that runs across several scenes stays where it is, with its captions.
 */

export type Scene = Extract<Item, { kind: "video" }>;

const NEAR = 1e-6;
/** How far words may run past the end of a scene and still belong to it. */
const SPILL = 0.3;
/** Captions cut shorter than this would only flash by. */
const MIN_CAPTION = 0.2;

const sceneTrack = (project: Project): Project["tracks"][number] | undefined => project.tracks.find((track) => track.kind === "video");

export function scenesOf(project: Project): readonly Scene[] {
  return (sceneTrack(project)?.items ?? []).filter((item): item is Scene => item.kind === "video").sort((a, b) => a.start - b.start);
}

/** While parts of a long video are still to come each has its own slot to land in, so nothing may close up. One that stopped has nothing coming, so it is edited like any other. */
function arriving(project: Project): boolean {
  return project.generation?.parts !== undefined && project.generation.state === "running";
}

function sceneFor(project: Project, itemId: string): Scene | null {
  return arriving(project) ? null : (scenesOf(project).find((scene) => scene.id === itemId) ?? null);
}

const startsIn = (scene: Scene, item: Item): boolean => item.start >= scene.start - NEAR && item.start < endOf(scene) - NEAR;
const fitsIn = (scene: Scene, item: Item): boolean => startsIn(scene, item) && endOf(item) <= endOf(scene) + SPILL;

type Voice = Extract<Item, { kind: "audio" | "video" }>;

/** The voice a caption writes down, when it is a sound or a presenter of its own and not the scene talking. */
export function voiceOf(project: Project, caption: Item): Voice | undefined {
  if (caption.kind !== "caption") return undefined;
  const video = sceneTrack(project);
  return project.tracks
    .filter((track) => track.id !== MUSIC_TRACK_ID && track !== video)
    .flatMap((track) => track.items)
    .find((item): item is Voice => (item.kind === "audio" || item.kind === "video") && item.volume > 0 && speaks(project, item) && caption.start >= item.start - NEAR && caption.start < endOf(item));
}

/** A caption on the same words of its voice, wherever that voice went. Null when those words are gone. */
function follow(caption: Item, was: Voice, now: Voice | undefined): Item | null {
  if (!now) return null;
  const ratio = speedOf(was) / speedOf(now);
  const at = (caption.start - was.start) * ratio - (now.trimIn - was.trimIn) / speedOf(now);
  return wordsWithin(caption, now, at, ratio);
}

/** A caption at a moment of the clip it is on, cut to the clip when it runs off either end. */
function wordsWithin(caption: Item, clip: Item, at: number, ratio: number): Item | null {
  const length = caption.duration * ratio;
  const hidden = Math.max(0, -at);
  const spill = Math.max(0, at + length - clip.duration);
  const duration = length - hidden - (spill > SPILL ? spill : 0);
  if (duration < Math.max(MIN_DURATION, Math.min(MIN_CAPTION, length))) return null;
  if (caption.kind !== "caption") return { ...caption, start: clip.start + at + hidden, duration };
  const words = caption.words?.map((word) => ({ ...word, start: word.start * ratio, end: word.end * ratio }));
  return { ...caption, start: clip.start + at + hidden, duration, ...(words ? { words: fitWords(words, hidden, duration) } : {}) };
}

/** Items cannot overlap on a track. Words and pictures end early to make room; a sound waits for the one before it. */
export function spread(items: readonly Item[]): Item[] {
  const placed: Item[] = [];
  for (const item of [...items].sort((a, b) => a.start - b.start)) {
    const last = placed.at(-1);
    if (!last || item.start >= endOf(last) - NEAR) {
      placed.push(item);
      continue;
    }
    const room = item.start - last.start;
    if (last.kind !== "audio" && last.kind !== "video" && room >= MIN_DURATION) {
      placed[placed.length - 1] = { ...last, duration: room };
      placed.push(item);
    } else placed.push({ ...item, start: endOf(last) });
  }
  return placed;
}

const lastEnd = (scenes: readonly Scene[]): number => scenes.reduce((latest, scene) => Math.max(latest, endOf(scene)), 0);

/** Scenes joined exactly where they meet, and never before the start: sums of lengths are off by a hair. */
function joined(scenes: readonly Scene[]): Scene[] {
  let end = 0;
  return [...scenes]
    .sort((a, b) => a.start - b.start)
    .map((scene) => {
      const start = Math.abs(scene.start - end) < NEAR ? end : Math.max(0, scene.start);
      end = start + scene.duration;
      return start === scene.start ? scene : { ...scene, start };
    });
}

/** A scene that used to follow another has nothing to fade from once it opens the video. */
function opening(scenes: readonly Scene[], before: readonly Scene[]): Scene[] {
  return scenes.map((scene, index) => (index === 0 && scene.transition && before[0]?.id !== scene.id ? { ...scene, transition: undefined } : scene));
}

/**
 * Puts the scenes as given and everything else where `place` says; null takes
 * an item out. Captions of a separate voice go wherever that voice went, and
 * words or pictures that ended with the video still do.
 */
function rebuild(project: Project, scenes: readonly Scene[], place: (item: Item) => Item | null): Project {
  const video = sceneTrack(project);
  const before = scenesOf(project);
  const placed = opening(joined(scenes), before);
  const [oldEnd, end] = [lastEnd(before), lastEnd(placed)];
  const kept = (item: Item): Item[] => {
    const start = Math.max(0, item.start);
    return item.duration < MIN_DURATION ? [] : [start === item.start ? item : { ...item, start }];
  };
  const withEnd = (was: Item, item: Item): Item | null => {
    if (placed.length === 0 || (item.kind !== "text" && item.kind !== "image") || endOf(was) > oldEnd + SPILL || endOf(item) <= end + NEAR) return item;
    return end - item.start < MIN_DURATION ? null : { ...item, duration: end - item.start };
  };
  const settled = project.tracks.map((track) => {
    if (track === video) return { ...track, items: placed };
    if (track.id === MUSIC_TRACK_ID || track.kind === "caption") return track;
    return { ...track, items: spread(track.items.flatMap((item) => {
      const next = place(item);
      const ended = next && withEnd(item, next);
      return ended ? kept(ended) : [];
    })) };
  });
  const now = new Map(settled.filter((track) => track !== video && track.kind !== "caption").flatMap((track) => track.items).map((item) => [item.id, item]));
  return {
    ...project,
    tracks: settled.map((track) => {
      if (track.kind !== "caption") return track;
      return { ...track, items: spread(track.items.flatMap((item) => {
        const voice = voiceOf(project, item);
        const next = voice ? follow(item, voice, now.get(voice.id) as Voice | undefined) : place(item);
        return next ? kept(next) : [];
      })) };
    }),
  };
}

/** An item on a scene after that scene was trimmed or its speed changed, so it stays on the same moment of footage. */
function ride(item: Item, was: Scene, now: Scene): Item | null {
  const ratio = speedOf(was) / speedOf(now);
  const offset = (item.start - was.start) * ratio - (now.trimIn - was.trimIn) / speedOf(now);
  if (item.kind === "text" || item.kind === "image") {
    const at = Math.max(0, offset);
    const duration = Math.min(item.duration, now.duration - at);
    return duration < MIN_DURATION ? null : { ...item, start: now.start + at, duration };
  }
  if (item.kind === "caption") return wordsWithin(item, now, offset, ratio);
  if (ratio !== 1) return { ...item, start: now.start + Math.max(0, offset) };
  const hidden = Math.max(0, -offset);
  const duration = Math.min(item.duration - hidden, now.duration - (offset + hidden));
  if (duration < MIN_DURATION) return null;
  return { ...item, start: now.start + offset + hidden, duration, trimIn: item.trimIn + hidden * speedOf(item) };
}

/** Changes or removes one scene, and brings what follows up to meet it. */
function resize(project: Project, scene: Scene, now: Scene | null): Project {
  const end = endOf(scene);
  const by = (now?.duration ?? 0) - scene.duration;
  const after = (item: Item): boolean => item.start >= end - NEAR;
  return rebuild(
    project,
    scenesOf(project).flatMap((other) => (other.id === scene.id ? (now ?? []) : after(other) ? { ...other, start: other.start + by } : other)),
    (item) => {
      if (fitsIn(scene, item)) return now ? ride(item, scene, now) : null;
      if (after(item)) return { ...item, start: item.start + by };
      const sound = item.kind === "audio" || item.kind === "video";
      return now === null && !sound && startsIn(scene, item) ? { ...item, start: scene.start } : item;
    },
  );
}

/** Moves everything from a moment on. */
function shiftFrom(project: Project, at: number, by: number): Project {
  const shift = <T extends Item>(item: T): T => (item.start >= at - NEAR ? { ...item, start: item.start + by } : item);
  return rebuild(project, scenesOf(project).map(shift), shift);
}

/** Opens room for a scene at a cut. After the last scene there is nothing to move: a voice already playing there is waiting for a picture. */
function makeRoom(project: Project, at: number, length: number): Project {
  return at >= lastEnd(scenesOf(project)) - NEAR ? project : shiftFrom(project, at, length);
}

interface Gap {
  readonly from: number;
  readonly to: number;
}

const TOUCHING = 0.02;

/** The stretches with no scene, which play as a black screen. */
export function gapsIn(project: Project): readonly Gap[] {
  if (arriving(project)) return [];
  const gaps: Gap[] = [];
  let at = 0;
  for (const scene of scenesOf(project)) {
    if (scene.start - at > TOUCHING) gaps.push({ from: at, to: scene.start });
    at = Math.max(at, endOf(scene));
  }
  return gaps;
}

export function closeGaps(project: Project): Result<Project> {
  const gaps = gapsIn(project);
  return ok([...gaps].reverse().reduce((next, gap) => shiftFrom(next, gap.to, gap.from - gap.to), project));
}

/** Takes an item out. A scene takes what is on it along, and the next scene comes up to fill its place. */
export function removeClip(project: Project, itemId: string, ripple = false): Result<Project> {
  const scene = sceneFor(project, itemId);
  return scene ? ok(resize(project, scene, null)) : deleteItem(project, itemId, ripple);
}

/** Drags one edge of an item to a time. The scenes after a trimmed scene stay joined to it. */
export function trimClip(project: Project, itemId: string, edge: "start" | "end", at: number): Result<Project> {
  const scene = sceneFor(project, itemId);
  if (!scene) return trimItem(project, itemId, edge, at);
  const speed = speedOf(scene);
  const moved = at - scene.start;
  const now: Scene = edge === "end" ? { ...scene, duration: moved } : { ...scene, duration: scene.duration - moved, trimIn: scene.trimIn + moved * speed };
  if (now.duration < MIN_DURATION) return fail("The clip cannot be shorter than a tenth of a second.");
  if (now.trimIn < -1e-9) return fail("There is no earlier footage to extend into.");
  if (now.trimIn + now.duration * speed > scene.sourceDuration + 1e-9) return fail("There is no more footage to extend into.");
  const keyframes = edge === "end" ? scene.keyframes : scene.keyframes?.map((k) => ({ ...k, t: k.t - moved })).filter((k) => k.t >= 0);
  return ok(resize(project, scene, { ...now, trimIn: Math.max(0, now.trimIn), keyframes: keyframes?.length ? keyframes : undefined }));
}

/** Changes how fast an item plays. A slowed scene pushes the later ones along. */
export function speedClip(project: Project, itemId: string, speed: number): Result<Project> {
  const scene = sceneFor(project, itemId);
  if (!scene) return setSpeed(project, itemId, speed);
  if (!(speed >= 0.25 && speed <= 4)) return fail("Speed runs from 0.25 to 4 times.");
  const duration = (scene.duration * speedOf(scene)) / speed;
  if (duration < MIN_DURATION) return fail("That would make the clip too short.");
  return ok(resize(project, scene, { ...scene, speed, duration }));
}

/** Puts a scene at a place in the order, 0 being first. */
export function placeScene(project: Project, itemId: string, index: number): Result<Project> {
  if (!sceneFor(project, itemId)) return fail("That is not a scene that can be moved yet.");
  const closed = closeGaps(project);
  if (!closed.ok) return closed;
  const scenes = scenesOf(closed.value);
  const scene = scenes.find((candidate) => candidate.id === itemId);
  if (!scene) return fail("That item does not exist.");
  const order = scenes.filter((candidate) => candidate !== scene);
  order.splice(Math.max(0, Math.min(order.length, index)), 0, scene);
  if (order.every((candidate, i) => candidate === scenes[i])) return ok(project);
  let at = 0;
  const moved = new Map<string, Scene>();
  for (const candidate of order) {
    moved.set(candidate.id, { ...candidate, start: at });
    at += candidate.duration;
  }
  return ok(
    rebuild(closed.value, [...moved.values()], (item) => {
      const home = scenes.find((candidate) => fitsIn(candidate, item));
      const now = home ? moved.get(home.id) : undefined;
      return home && now ? { ...item, start: item.start + now.start - home.start } : item;
    }),
  );
}

/** Moves an item to a time. A scene takes the place in the order that it was dragged to. */
export function moveClip(project: Project, itemId: string, start: number): Result<Project> {
  const scene = sceneFor(project, itemId);
  if (!scene) return moveItem(project, itemId, start);
  const edge = start > scene.start ? start + scene.duration : start;
  const index = scenesOf(project).filter((other) => other !== scene && other.start + other.duration / 2 < edge).length;
  return placeScene(project, itemId, index);
}

/** Puts a new scene in at the cut nearest to a time, and moves what follows along to make room. */
export function insertScene(project: Project, item: Scene, at: number): Result<Project> {
  const track = sceneTrack(project);
  if (!track) return fail("That track does not exist.");
  const scenes = scenesOf(project);
  const cuts = [...scenes.map((scene) => scene.start), lastEnd(scenes)];
  if (arriving(project)) return addItem(project, track.id, { ...item, start: at });
  const start = cuts.reduce((best, cut) => (Math.abs(cut - at) < Math.abs(best - at) ? cut : best), cuts[0] ?? 0);
  return addItem(makeRoom(project, start, item.duration), track.id, { ...item, start });
}

/** A copy of an item straight after it. A scene is copied with the words, pictures and sounds on it. */
export function duplicateClip(project: Project, itemId: string, newId: () => string): Result<Project> {
  const found = locate(project, itemId);
  if (!found) return fail("That item does not exist.");
  const scene = sceneFor(project, itemId);
  if (!scene) {
    if (found.track.kind === "video") return fail("Wait for every part to arrive before copying a scene.");
    if (found.track.id === MUSIC_TRACK_ID) return fail("The music already plays under the whole video.");
    const after = found.track.items.filter((item) => item.start >= endOf(found.item) - NEAR).sort((a, b) => a.start - b.start);
    let start = endOf(found.item);
    for (const item of after) {
      if (item.start - start >= found.item.duration - NEAR) break;
      start = endOf(item);
    }
    return addItem(project, found.track.id, { ...found.item, id: newId(), start });
  }
  const length = scene.duration;
  const copied = (item: Item): boolean => {
    const voice = voiceOf(project, item);
    return fitsIn(scene, item) && (!voice || fitsIn(scene, voice));
  };
  const roomy = makeRoom(project, endOf(scene), length);
  return ok({
    ...roomy,
    tracks: roomy.tracks.map((track) => {
      if (track.id === MUSIC_TRACK_ID) return track;
      const copies = track.items.filter((item) => item.id === scene.id || (track.kind !== "video" && copied(item)));
      return copies.length === 0 ? track : { ...track, items: spread([...track.items, ...copies.map((item) => ({ ...item, id: newId(), start: item.start + length }))]) };
    }),
  });
}

/** Cuts a stretch of time out of the video and joins what is left. */
export function cutOut(project: Project, from: number, to: number, newId: () => string): Result<Project> {
  if (arriving(project)) return fail("Wait for every part to arrive before cutting time out.");
  if (!(to - from >= MIN_DURATION)) return fail("That is too short to cut out.");
  const touched = scenesOf(project).filter((scene) => scene.start < to - NEAR && endOf(scene) > from + NEAR);
  if (touched.length === 0) return fail("There is no video there to cut out.");
  let next = project;
  for (const scene of [...touched].reverse()) {
    const head = Math.max(0, from - scene.start);
    const tail = Math.max(0, endOf(scene) - to);
    let result: Result<Project>;
    if (head < MIN_DURATION && tail < MIN_DURATION) result = removeClip(next, scene.id);
    else if (head < MIN_DURATION) result = trimClip(next, scene.id, "start", to);
    else if (tail < MIN_DURATION) result = trimClip(next, scene.id, "end", from);
    else {
      const rest = newId();
      const cut = splitItem(next, scene.id, to, rest);
      result = cut.ok ? trimClip(cut.value, scene.id, "end", from) : cut;
    }
    if (!result.ok) return result;
    next = result.value;
  }
  return ok(next);
}

type Steady = (project: Project, key: string, edit: (before: Project) => Result<Project>) => Result<Project>;

/**
 * Runs each step of a slider on the project as it was before the slider moved.
 * Going down and back up again then leaves everything as it was, instead of
 * cutting what is on the scene a little more at every step.
 */
export function steady(): Steady {
  let kept: { readonly key: string; readonly before: Project; readonly after: Project } | null = null;
  return (project, key, edit) => {
    const before = kept?.key === key && kept.after === project ? kept.before : project;
    const result = edit(before);
    if (result.ok) kept = { key, before, after: result.value };
    return result;
  };
}

const fromStart = steady();

/** Sets a scene's speed from where it stood before this run of changes, so the slider and its reset both put everything back. */
export function setSceneSpeed(project: Project, itemId: string, speed: number): Result<Project> {
  return fromStart(project, itemId, (before) => speedClip(before, itemId, speed));
}
