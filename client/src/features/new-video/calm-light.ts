import { comet, roundOff } from "./warp-light.ts";

/** The light inside the length slider on Auto: the sprint's own light at walking pace, drifting out from the handle on the left. */

const HANDLE = 22;
const DRIFTERS = 11;
const WAVES = [
  { long: 210, high: 0.3, pace: 0.42, tint: "rgb(120 170 255 / 0.34)" },
  { long: 290, high: 0.24, pace: -0.3, tint: "rgb(190 200 255 / 0.26)" },
  { long: 160, high: 0.18, pace: 0.6, tint: "rgb(90 140 255 / 0.3)" },
] as const;

/** Gives back a function that moves the light on by some seconds and draws it. */
export function calmLight(canvas: HTMLCanvasElement, width: number, height: number, scale: number): (seconds: number) => void {
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const pen = canvas.getContext("2d");
  if (!pen) return () => undefined;
  const light = comet();
  const middle = height / 2;
  const drifters = Array.from({ length: DRIFTERS }, () => ({ x: Math.random() * width, y: height * (0.15 + Math.random() * 0.7), depth: Math.random(), sway: Math.random() * Math.PI * 2 }));
  let clock = 0;

  return (seconds) => {
    clock += seconds;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.globalCompositeOperation = "source-over";
    pen.globalAlpha = 1;
    const base = pen.createLinearGradient(0, 0, width, 0);
    base.addColorStop(0, "#4c8dff");
    base.addColorStop(0.55, "#2463ee");
    base.addColorStop(1, "#1747bd");
    pen.fillStyle = base;
    pen.fillRect(0, 0, width, height);

    pen.globalCompositeOperation = "lighter";
    for (const [index, wave] of WAVES.entries()) {
      pen.fillStyle = wave.tint;
      pen.beginPath();
      pen.moveTo(0, height);
      for (let x = 0; x <= width; x += 6) pen.lineTo(x, middle + index * 5 + Math.sin((x / wave.long) * Math.PI * 2 - clock * wave.pace * 2) * height * wave.high);
      pen.lineTo(width, height);
      pen.fill();
    }

    const breath = 0.42 + 0.14 * Math.sin(clock * 1.1);
    const glow = pen.createRadialGradient(HANDLE, middle, 8, HANDLE, middle, 90);
    glow.addColorStop(0, `rgb(225 232 255 / ${breath})`);
    glow.addColorStop(1, "rgb(120 170 255 / 0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, width, height);

    for (const drifter of drifters) {
      drifter.x += (12 + 22 * drifter.depth) * seconds;
      const long = 34 + 44 * drifter.depth;
      if (drifter.x - long > width) drifter.x = 0;
      const across = Math.min(1, Math.max(0, drifter.x / width));
      const thick = 4 + 5 * drifter.depth;
      pen.globalAlpha = Math.sin(across * Math.PI) * (0.25 + 0.4 * drifter.depth);
      pen.drawImage(light, drifter.x - long, drifter.y + Math.sin(clock * 0.7 + drifter.sway) * 3 - thick / 2, long, thick);
    }
    roundOff(pen, width, height);
  };
}
