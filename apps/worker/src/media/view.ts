// VD-221 and VD-215. One look at the whole episode and its seek preview: the judge scores every picture, and the best ones
// become the covers we offer. Nothing is offered near a picture the judge doubted, and nothing at all when it did not see
// everything.
import { EDGE, sampleFrames } from "./frames.ts";
import type { Video } from "./inspect.ts";
import { judging, type Judge, type Verdict } from "./judge.ts";
import { sampleSheets } from "./sheets.ts";
import { stills } from "./still.ts";

const CELL = 24;
const SIDE = EDGE / CELL;
interface Quality {
  light: number;
  /** How far the picture is from one flat colour. */
  spread: number;
  /** Fine detail: low in a blurred picture. */
  detail: number;
  /** 16x16 grey, to tell one scene from another. */
  print: number[];
}
export type Shown = Quality & { ms: number };

const mean = (list: readonly number[]): number => {
  let sum = 0;
  for (const x of list) sum += x;
  return sum / Math.max(1, list.length);
};
const apart = (a: readonly number[], b: readonly number[]): number =>
  mean(a.map((x, i) => Math.abs(x - (b[i] ?? 0))));

/** Reads green only: it carries most of the light, and this runs for every picture. */
export function measure(rgb: Uint8Array): Quality {
  const cells = new Array<number>(SIDE * SIDE).fill(0);
  let edges = 0;
  for (let y = 1; y < EDGE; y++)
    for (let x = 1; x < EDGE; x++) {
      const at = (y * EDGE + x) * 3 + 1;
      const here = rgb[at] ?? 0;
      const cell = Math.floor(y / CELL) * SIDE + Math.floor(x / CELL);
      cells[cell] = (cells[cell] ?? 0) + here / (CELL * CELL);
      edges += Math.abs(here - (rgb[at - 3] ?? 0)) + Math.abs(here - (rgb[at - EDGE * 3] ?? 0));
    }
  const light = mean(cells);
  return {
    light,
    spread: mean(cells.map((c) => Math.abs(c - light))),
    detail: edges / EDGE ** 2,
    print: cells,
  };
}

const usable = ({ light, spread }: Quality): boolean => light > 35 && light < 225 && spread > 10;

/** Up to three pictures: the finest of each third of the episode, each from another scene. */
export function pick(shown: readonly Shown[], marked: readonly number[], seconds: number): Shown[] {
  const last = seconds * 1000 - 100; // the very end is a held copy of the last picture
  const good = shown.filter(
    (s) => usable(s) && s.ms < last && !marked.some((bad) => Math.abs(bad - s.ms) <= 1000),
  );
  const chosen: Shown[] = [];
  for (const third of [0, 1, 2]) {
    const [best] = good
      .filter(({ ms }) => Math.min(2, Math.floor((ms * 3) / (seconds * 1000))) === third)
      .filter(({ print }) => chosen.every((other) => apart(other.print, print) > 12))
      .toSorted((a, b) => b.detail - a.detail);
    if (best) chosen.push(best);
  }
  return chosen;
}

interface Work {
  dir: string;
  signal?: AbortSignal | undefined;
  onProgress?: ((share: number) => void) | undefined;
}
export interface View {
  verdict: Verdict;
  /** Milliseconds of the covers to offer. */
  posters: number[];
  /** Where the picture stands still or is black: a warning for the creator. */
  stills: string[];
}
export async function view(
  judge: Judge,
  [file, video]: [string, Video],
  work: Work,
): Promise<View> {
  const { dir, signal, onProgress } = work;
  const bench = judging(judge);
  const seen: Quality[] = [];
  const taken = await sampleFrames(file, video, {
    dir,
    signal,
    see: async (rgb) => {
      seen.push(measure(rgb));
      onProgress?.(Math.min(1, seen.length / (3 * video.seconds + 1)));
      await bench.see(rgb);
    },
  });
  const small = await sampleSheets(video, { dir, signal, see: bench.see });
  const verdict = bench.verdict({ ...taken, times: [...taken.times, ...small.times] });
  const told = { verdict, stills: await stills(dir, video.seconds) };
  if (verdict.away) return { ...told, posters: [] };
  const shown = seen.map((quality, i) => ({ ...quality, ms: taken.times[i] ?? 0 }));
  return { ...told, posters: pick(shown, verdict.marked, video.seconds).map(({ ms }) => ms) };
}
