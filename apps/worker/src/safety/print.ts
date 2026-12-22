// VD-711. A picture print: 64 bits a second that say which of the picture's slow waves are strong. Another codec, size, logo or
// shade leaves most bits alone. A crop does not, so the middle of each picture is printed as well.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { note, PIECES, type Places } from "./closer";
import { type Sound, SOUND_FILE, soundOf } from "./sound";

export { SOUND_FILE, SOUND_FILTER } from "./sound";

const EDGE = 64;
/** The picture at each full second, small and grey. The media worker writes them with this filter, as raw bytes, into PRINT_FILE. */
export const PRINT_FILTER = `fps=1:round=up,scale=${EDGE}:${EDGE}:flags=area,format=gray`;
export const PRINT_FILE = "print.gray";
/** The whole picture, seven eighths and three quarters of it. */
export const WINDOWS = [64, 56, 48] as const;
export const HASH = 8;
/** Below this spread of grey a picture is black, white or empty, and looks like every other such picture. */
const FLAT = 6;

/** The 64 slowest waves after the average, each as sideways and downward count. */
const WAVES = Array.from({ length: 12 * 12 }, (_, i) => ({ u: i % 12, v: Math.floor(i / 12) }))
  .sort((a, b) => 13 * (a.u + a.v) + a.u - 13 * (b.u + b.v) - b.u)
  .slice(1, 65);
const cosines = (size: number): Float64Array[] =>
  Array.from({ length: 12 }, (_, u) =>
    Float64Array.from({ length: size }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / 2 / size)),
  );
const TABLES = WINDOWS.map((size) => ({ size, cos: cosines(size) }));

const dot = (a: Float64Array, b: Float64Array): number =>
  a.reduce((sum, x, i) => sum + x * (b[i] ?? 0), 0);

/** Null for a flat picture, else how strong each wave is. */
function waves(picture: Uint8Array, { size, cos }: (typeof TABLES)[number]): number[] | null {
  const from = (EDGE - size) / 2;
  const rows = Array.from({ length: size }, (_, y) =>
    Float64Array.from(picture.subarray((from + y) * EDGE + from, (from + y) * EDGE + from + size)),
  );
  const average = (weigh: (row: Float64Array) => Float64Array): number =>
    rows.reduce((sum, row) => sum + dot(row, weigh(row)), 0) / size ** 2;
  const mean = average((row) => row.map(() => 1));
  const power = average((row) => row);
  if (power - mean ** 2 < FLAT ** 2) return null;
  const across = cos.map((wave) => Float64Array.from(rows, (row) => dot(row, wave)));
  return WAVES.map(({ u, v }) => {
    const [column, wave] = [across[u], cos[v]];
    return column && wave ? dot(column, wave) : 0;
  });
}
const HALF = 32;
interface Bits {
  words: [number, number];
  /** Of each word, the bits that nearly fell the other way. */
  weak: [number[], number[]];
}
function bits(strengths: number[]): Bits {
  const middle = strengths.toSorted((a, b) => a - b)[HALF] ?? 0;
  const words: Bits["words"] = [0, 0];
  for (const [i, s] of strengths.entries())
    if (s >= middle) words[i < HALF ? 0 : 1] |= 1 << (i % HALF);
  const near = strengths.map((s, i) => ({ i, far: Math.abs(s - middle) }));
  near.sort((a, b) => a.far - b.far);
  const weakest = (from: number): number[] =>
    near.flatMap(({ i }) => (i >= from && i < from + HALF ? [i - from] : [])).slice(0, 3);
  return { words, weak: [weakest(0), weakest(HALF)] };
}

export interface Print {
  /** Which way of printing this is; two ways are never compared with each other. */
  version: number;
  seconds: number;
  /** Eight bytes a second, one window after the other; all zero for a flat picture. */
  hashes: Buffer;
  /** The same for the picture seen in a mirror. */
  mirrored: Buffer;
  places: Places;
  sound: Sound;
}
/** A mirror turns every odd sideways wave upside down and leaves the others. */
const turned = (strengths: number[]): number[] =>
  strengths.map((s, k) => ((WAVES[k]?.u ?? 0) % 2 === 1 ? -s : s));

/** Writes down one look at second `i` through window `w`, straight and in a mirror. */
function add(
  { seconds, hashes, mirrored, places }: Print,
  found: number[],
  [w, i]: [number, number],
): void {
  for (const [side, out] of [hashes, mirrored].entries()) {
    const { words, weak } = bits(side === 0 ? found : turned(found));
    for (const half of [0, 1] as const) {
      out.writeInt32BE(words[half], (w * seconds + i) * HASH + 4 * half);
      const place = i * PIECES + 4 * w + 2 * half + side;
      note(places, { word: words[half], weak: weak[half], place });
    }
  }
}
export function printOf(pictures: Uint8Array, samples: Int16Array = new Int16Array()): Print {
  const seconds = Math.floor(pictures.length / EDGE ** 2);
  const size = WINDOWS.length * seconds * HASH;
  const print: Print = {
    version: 1,
    seconds,
    hashes: Buffer.alloc(size),
    mirrored: Buffer.alloc(size),
    places: new Map(),
    sound: soundOf(samples),
  };
  for (const [w, table] of TABLES.entries())
    for (let i = 0; i < seconds; i++) {
      const found = waves(pictures.subarray(i * EDGE ** 2, (i + 1) * EDGE ** 2), table);
      if (found !== null) add(print, found, [w, i]);
    }
  return print;
}
/** Raw samples of a file that may not be there: a video without a sound. */
async function samplesOf(file: string): Promise<Int16Array> {
  let raw: Buffer;
  try {
    raw = await readFile(file);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return new Int16Array();
    throw error;
  }
  return new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 2));
}
/** The print of the video whose small pictures and samples lie in this folder. */
export const fingerprint = async (dir: string): Promise<Print> =>
  printOf(await readFile(join(dir, PRINT_FILE)), await samplesOf(join(dir, SOUND_FILE)));
