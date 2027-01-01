import { GRAIN_SIZE, GRAIN_STRENGTH, GRAIN_WIDTH, grainOffset, grainTile } from "../core/grain.ts";

let tile: HTMLCanvasElement | null = null;

function grain(): HTMLCanvasElement | null {
  if (tile) return tile;
  const made = document.createElement("canvas");
  made.width = GRAIN_SIZE;
  made.height = GRAIN_SIZE;
  const ctx = made.getContext("2d");
  if (!ctx) return null;
  ctx.putImageData(new ImageData(grainTile(), GRAIN_SIZE, GRAIN_SIZE), 0, 0);
  tile = made;
  return tile;
}

/** Lays a camera's light grain over what is drawn so far. */
export function drawGrain(ctx: CanvasRenderingContext2D, time: number): void {
  const square = grain();
  const pattern = square ? ctx.createPattern(square, "repeat") : null;
  if (!pattern) return;
  const { x, y } = grainOffset(time);
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = GRAIN_STRENGTH;
  ctx.fillStyle = pattern;
  const scale = Math.min(ctx.canvas.width, ctx.canvas.height) / GRAIN_WIDTH;
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  ctx.fillRect(x, y, ctx.canvas.width / scale, ctx.canvas.height / scale);
  ctx.restore();
}
