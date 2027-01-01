import { type Item, type Project } from "./types.ts";

/** The width and height of the square of grain that is repeated over the picture. */
export const GRAIN_SIZE = 256;
/** The width of video the grain is drawn for. A smaller picture gets it smaller, so a preview looks like its export. */
export const GRAIN_WIDTH = 1080;
/** How strongly it shows: enough to take the waxy smoothness off skin and walls, too little to notice as noise. */
export const GRAIN_STRENGTH = 0.12;
/** How much of the colour is taken back. AI clips come out more vivid than a phone films, most of all on skin. */
export const COLOUR_EASE = 0.12;
/** A camera's grain changes with every picture it takes, at the speed of film. */
const PICTURES_A_SECOND = 24;

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** A square of soft grey grain around middle grey, the same every time, so an export looks like its preview. */
export function grainTile(): Uint8ClampedArray<ArrayBuffer> {
  const random = seeded(41);
  const raw = Float32Array.from({ length: GRAIN_SIZE * GRAIN_SIZE }, () => random() + random() + random() - 1.5);
  const at = (x: number, y: number): number => raw[((y + GRAIN_SIZE) % GRAIN_SIZE) * GRAIN_SIZE + ((x + GRAIN_SIZE) % GRAIN_SIZE)] ?? 0;
  const pixels = new Uint8ClampedArray(GRAIN_SIZE * GRAIN_SIZE * 4);
  for (let y = 0; y < GRAIN_SIZE; y += 1) {
    for (let x = 0; x < GRAIN_SIZE; x += 1) {
      const soft = at(x, y) * 0.5 + (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) * 0.25;
      const start = (y * GRAIN_SIZE + x) * 4;
      pixels.fill(128 + soft * 110, start, start + 3);
      pixels[start + 3] = 255;
    }
  }
  return pixels;
}

/** Where the grain sits at a moment of the video. */
export function grainOffset(time: number): { readonly x: number; readonly y: number } {
  const picture = Math.floor(time * PICTURES_A_SECOND + 1e-6);
  return { x: (picture * 97) % GRAIN_SIZE, y: (picture * 61) % GRAIN_SIZE };
}

/** Whether a clip was made by AI. The person's own footage already has a real camera's grain, wherever it was added. */
export function madeByAI(project: Project, item: Item): boolean {
  if (item.kind !== "video") return false;
  const part = project.generation?.parts?.find((each) => each.mediaId !== undefined && item.src === `media:${each.mediaId}`);
  return part ? part.sourceSeconds === undefined : project.assets?.some((asset) => asset.src === item.src && asset.ai === true) === true;
}
