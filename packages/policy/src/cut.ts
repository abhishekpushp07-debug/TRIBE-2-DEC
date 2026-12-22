// VD-215.07, VD-821.09: which part of an upright picture becomes its cover. The worker cuts by this rule and the pages show it
// before anything is saved. The phone's own copy holds to the same examples: test/cuts.json.

interface Picture {
  readonly width: number;
  readonly height: number;
}
/** What the creator chose: the point to follow, from 0 to 1 across and down, and how much nearer than the largest cut. */
export interface Cut {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}
/** Whole pixels of the picture. */
export interface Part {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
export const MIDDLE: Cut = { x: 0.5, y: 0.5, zoom: 1 };

/** Starts so that `at` stands in the middle of `size`, as far as the picture goes. */
const start = (at: number, size: number, whole: number) =>
  Math.min(Math.max(Math.floor(at * whole - size / 2 + 0.5), 0), whole - size);

/** The largest upright 9:16 part, made smaller by the zoom, around the chosen point and never outside the picture. */
export function partOf({ width, height }: Picture, { x, y, zoom }: Cut): Part {
  const w = Math.max(1, Math.floor(Math.min(width, (height * 9) / 16) / zoom));
  const h = Math.max(1, Math.floor(Math.min(height, (width * 16) / 9) / zoom));
  return { x: start(x, w, width), y: start(y, h, height), w, h };
}
