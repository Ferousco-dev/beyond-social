interface Point {
  readonly x: number;
  readonly y: number;
}

/** How close to the edge words may come, as a share of the frame. */
const EDGE = 0.01;

const within = (centre: number, size: number, frame: number): number => {
  const nearest = size / 2 + frame * EDGE;
  return nearest * 2 >= frame ? frame / 2 : Math.min(frame - nearest, Math.max(nearest, centre));
};

/** The middle of a block of words, moved only as far as it takes for all of it to be on the video. */
export function keptInside(centre: Point, block: { readonly w: number; readonly h: number }, frame: { readonly width: number; readonly height: number }): Point {
  return { x: within(centre.x, block.w, frame.width), y: within(centre.y, block.h, frame.height) };
}
