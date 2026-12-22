// A card with an arrow that has no symmetry at all: turned, mirrored or stretched, it never looks like itself. In greys, so
// that no difference of colours hides one of shape.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { ffmpeg, save } from "./files.ts";

const run = promisify(execFile);
export const CARD = { w: 1080, h: 1920 };
/** x, y, width, height and grey: a shaft, one half of a head, and two corners that differ. */
const SHAPES: [number, number, number, number, number][] = [
  [480, 320, 120, 1200, 230],
  [280, 320, 200, 120, 230],
  [80, 80, 200, 200, 150],
  [800, 1600, 200, 240, 190],
];

/** The card as a viewer should see it, one byte for each pixel. */
function drawn(): Buffer {
  const card = Buffer.alloc(CARD.w * CARD.h, 48);
  for (const [x, y, w, h, grey] of SHAPES)
    for (let row = y; row < y + h; row++) card.fill(grey, row * CARD.w + x, row * CARD.w + x + w);
  return card;
}

/** The first four numbers of a turn mark: where a stored pixel goes on the screen. */
export type Turn = readonly [number, number, number, number];
/** All eight ways to hold a camera, with and without a mirror. */
export const TURNS: Record<string, Turn> = {
  "0": [1, 0, 0, 1],
  "90": [0, 1, -1, 0],
  "180": [-1, 0, 0, -1],
  "270": [0, -1, 1, 0],
  "0 mirrored": [-1, 0, 0, 1],
  "90 mirrored": [0, 1, 1, 0],
  "180 mirrored": [1, 0, 0, -1],
  "270 mirrored": [0, -1, -1, 0],
};

/** The card as a camera stores it, so that this turn puts it upright again. */
export async function stored(file: string, [a, b, c, d]: Turn): Promise<string> {
  const card = drawn();
  const [w, h] = a === 0 ? [CARD.h, CARD.w] : [CARD.w, CARD.h];
  const across = Math.max(0, -a * (w - 1), -c * (h - 1));
  const down = Math.max(0, -b * (w - 1), -d * (h - 1));
  const out = Buffer.alloc(w * h);
  for (let q = 0; q < h; q++)
    for (let p = 0; p < w; p++) {
      const [x, y] = [a * p + c * q + across, b * p + d * q + down];
      out[q * w + p] = card[y * CARD.w + x] ?? 0;
    }
  return save(file, Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`), out]));
}

interface Size {
  w: number;
  h: number;
}
const CELLS = { w: 54, h: 96 };
/** One picture of a film in so many greys, seen as a player shows it. */
async function greys(film: string, { w, h }: Size, at = 0): Promise<Buffer> {
  const how = `-vf scale=${w}:${h}:flags=area,format=gray -frames:v 1 -f rawvideo -`;
  const args = ["-v", "error", "-i", film, "-ss", String(at), ...how.split(" ")];
  const { stdout } = await run("ffmpeg", args, { encoding: "buffer", maxBuffer: 2 ** 24 });
  return stdout;
}
/** How wide and how high a white shape in the middle of a black picture is, to a part of a pixel. */
export async function sides(film: string, size: Size): Promise<[number, number]> {
  const seen = await greys(film, size);
  const { w, h } = size;
  const [black, white] = [Math.min(...seen.subarray(0, w)), seen[(h / 2) * w + w / 2] ?? 0];
  const lit = (i: number) => ((seen[i] ?? 0) - black) / (white - black);
  let [across, down] = [0, 0];
  for (let x = 0; x < w; x++) across += lit((h / 2) * w + x);
  for (let y = 0; y < h; y++) down += lit(y * w + w / 2);
  return [across, down];
}
/** How far one picture of a film is from the card at its worst place, from 0 to 255. Under 45 it is the card. */
export async function unlike(film: string, at = 0): Promise<number> {
  const seen = await greys(film, CELLS, at);
  if (seen.length !== CELLS.w * CELLS.h) throw new Error(`${film} shows nothing at ${at} s`);
  const card = drawn();
  const side = CARD.w / CELLS.w;
  let worst = 0;
  for (const [i, grey] of seen.entries()) {
    const [x, y] = [(i % CELLS.w) * side, Math.floor(i / CELLS.w) * side];
    const middle = card[(y + side / 2) * CARD.w + x + side / 2] ?? 0;
    worst = Math.max(worst, Math.abs(grey - middle));
  }
  return worst;
}

const FAST = "-c:v libx264 -preset ultrafast -crf 18 -pix_fmt yuv420p";
/** The upright card as a film of another size. */
export async function film(dir: string, name: string, how: string): Promise<string> {
  const card = await stored(join(dir, "card.pgm"), [1, 0, 0, 1]);
  await ffmpeg(`-loop 1 -framerate 24 -i ${card} ${how.replace("FAST", FAST)} ${join(dir, name)}`);
  return join(dir, name);
}
