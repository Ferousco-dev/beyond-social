/** The moving light inside the length slider at three minutes: soft streaks at different depths, and sparks off the handle. */

interface Streak {
  x: number;
  y: number;
  depth: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const STREAKS = 46;
const SPARKS = 22;
/** How far the handle's middle sits from the right end. */
const HANDLE = 22;

/** One comet of light: a faint tail that thickens into a bright, soft head. */
export function comet(): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = 256;
  sprite.height = 32;
  const pen = sprite.getContext("2d");
  if (!pen) return sprite;
  for (let x = 0; x < 256; x += 1) {
    const along = x / 255;
    const bright = along < 0.94 ? (along / 0.94) ** 2.6 : 1 - (along - 0.94) / 0.06;
    const reach = 3 + 13 * along;
    const across = pen.createLinearGradient(0, 16 - reach, 0, 16 + reach);
    across.addColorStop(0, "rgb(170 190 255 / 0)");
    across.addColorStop(0.36, `rgb(170 190 255 / ${bright * 0.22})`);
    across.addColorStop(0.5, `rgb(255 236 255 / ${bright})`);
    across.addColorStop(0.64, `rgb(170 190 255 / ${bright * 0.22})`);
    across.addColorStop(1, "rgb(170 190 255 / 0)");
    pen.fillStyle = across;
    pen.fillRect(x, 0, 1, 32);
  }
  return sprite;
}

/** Shades the top and bottom edges, so the bar reads as a round tube. */
export function roundOff(pen: CanvasRenderingContext2D, width: number, height: number): void {
  pen.globalCompositeOperation = "source-over";
  pen.globalAlpha = 1;
  const round = pen.createLinearGradient(0, 0, 0, height);
  round.addColorStop(0, "rgb(255 255 255 / 0.16)");
  round.addColorStop(0.28, "rgb(255 255 255 / 0)");
  round.addColorStop(0.7, "rgb(3 16 80 / 0)");
  round.addColorStop(1, "rgb(3 16 80 / 0.34)");
  pen.fillStyle = round;
  pen.fillRect(0, 0, width, height);
}

/** Gives back a function that moves the light on by some seconds and draws it. */
export function warpLight(canvas: HTMLCanvasElement, width: number, height: number, scale: number): (seconds: number) => void {
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const pen = canvas.getContext("2d");
  if (!pen) return () => undefined;
  const light = comet();
  const middle = height / 2;
  const handle = width - HANDLE;
  const depth = (): number => Math.random() ** 2.2;
  const streaks: Streak[] = Array.from({ length: STREAKS }, () => ({ x: Math.random() * width * 1.4, y: Math.random() * height, depth: depth() }));
  const fresh = (): Spark => {
    const angle = Math.PI + (Math.random() - 0.5) * 2.3;
    const speed = 50 + Math.random() * 130;
    return { x: handle + Math.cos(angle) * 17, y: middle + Math.sin(angle) * 17, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.45, life: 1 };
  };
  const sparks: Spark[] = Array.from({ length: SPARKS }, () => ({ ...fresh(), life: Math.random() }));
  let clock = 0;

  return (seconds) => {
    clock += seconds;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.globalCompositeOperation = "source-over";
    pen.globalAlpha = 1;
    const base = pen.createLinearGradient(0, 0, width, 0);
    base.addColorStop(0, "#0a2fa8");
    base.addColorStop(0.5, "#1558f0");
    base.addColorStop(1, "#4c9bff");
    pen.fillStyle = base;
    pen.fillRect(0, 0, width, height);

    pen.globalCompositeOperation = "lighter";
    const heat = 0.5 + 0.08 * Math.sin(clock * 9) + 0.05 * Math.sin(clock * 23);
    const glow = pen.createRadialGradient(handle, middle, 8, handle, middle, 105);
    glow.addColorStop(0, `rgb(205 205 255 / ${heat})`);
    glow.addColorStop(0.35, `rgb(105 140 255 / ${heat * 0.5})`);
    glow.addColorStop(1, "rgb(40 110 255 / 0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, width, height);

    for (const streak of streaks) {
      const rush = 0.7 + 0.9 * Math.max(0, streak.x / width);
      streak.x += (130 + 620 * streak.depth) * rush * seconds;
      const long = (26 + 120 * streak.depth) * rush;
      if (streak.x - long > width) {
        streak.x = -Math.random() * 60;
        streak.y = Math.random() * height;
        streak.depth = depth();
      }
      const thick = 3 + 9 * streak.depth;
      const pull = Math.max(0, streak.x / width) ** 3 * 0.35;
      const y = streak.y + (middle - streak.y) * pull;
      pen.globalAlpha = 0.22 + 0.68 * streak.depth;
      pen.drawImage(light, streak.x - long, y - thick / 2, long, thick);
    }

    for (const [index, spark] of sparks.entries()) {
      spark.life -= seconds * 2.1;
      if (spark.life <= 0) {
        sparks[index] = fresh();
        continue;
      }
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      pen.globalAlpha = spark.life * 0.9;
      pen.strokeStyle = "#f4f2ff";
      pen.lineWidth = 0.35 + spark.life * 0.65;
      pen.lineCap = "round";
      pen.beginPath();
      pen.moveTo(spark.x, spark.y);
      pen.lineTo(spark.x - spark.vx * 0.035, spark.y - spark.vy * 0.035);
      pen.stroke();
    }

    roundOff(pen, width, height);
  };
}
