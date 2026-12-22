// VD-523. A picture of a post is shown as it was taken, not cut to the shape of a cover: up to three widths of the whole picture,
// none larger than what was sent, and a very tall one bounded by its height.
import { source } from "./cage.ts";
import type { Size, Work } from "./cover.ts";
import { jpeg } from "./jpeg.ts";

const WIDTHS = [
  { most: 360, mostBytes: 40_000 },
  { most: 720, mostBytes: 110_000 },
  { most: 1080, mostBytes: 200_000 },
];
/** Below this a picture fills no phone. */
export const LEAST = 320;
const even = (n: number) => Math.max(2, 2 * Math.round(n / 2));

/** The pictures from `upright.png`, and the size of the largest. */
export async function writeWhole(
  upright: Size,
  work: Work,
): Promise<{ names: string[]; size: Size }> {
  const names: string[] = [];
  let size = upright;
  for (const { most, mostBytes } of WIDTHS) {
    const by = Math.min(1, most / upright.w, (2 * most) / upright.h);
    size = { w: even(upright.w * by), h: even(upright.h * by) };
    const filter = `scale=${size.w}:${size.h}:flags=lanczos,setsar=1`;
    const out = `${most}.jpg`;
    await jpeg({ input: source("png_pipe", "upright.png"), filter, out, mostBytes }, work);
    names.push(out);
    if (by === 1) break;
  }
  return { names, size };
}
