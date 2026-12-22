// VD-711. A picture print: 64 bits a second that say which of the picture's slow waves are strong. Another codec, size, logo or
// shade leaves most bits alone. A crop does not, so the middle of each picture is printed as well.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const EDGE = 64;
/** One small grey picture a second. The media worker writes them with this filter, as raw bytes, into PRINT_FILE. */
export const PRINT_FILTER = `fps=1,scale=${EDGE}:${EDGE}:flags=area,format=gray`;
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
  const mean =
    rows.reduce(
      (sum, row) =>
        sum +
        dot(
          row,
          row.map(() => 1),
        ),
      0,
    ) /
    size ** 2;
  const power = rows.reduce((sum, row) => sum + dot(row, row), 0) / size ** 2;
  if (power - mean ** 2 < FLAT ** 2) return null;
  const across = cos.map((wave) => Float64Array.from(rows, (row) => dot(row, wave)));
  return WAVES.map(({ u, v }) => {
    const [column, wave] = [across[u], cos[v]];
    return column && wave ? dot(column, wave) : 0;
  });
}
function bits(strengths: number[], out: Buffer): void {
  const middle = strengths.toSorted((a, b) => a - b)[32] ?? 0;
  for (const [i, s] of strengths.entries())
    if (s >= middle) out[i >> 3] = (out[i >> 3] ?? 0) | (1 << (i & 7));
}

export interface Print {
  seconds: number;
  /** Eight bytes a second, one window after the other; all zero for a flat picture. */
  hashes: Buffer;
  /** The same for the picture seen in a mirror. */
  mirrored: Buffer;
}
export function printOf(pictures: Uint8Array): Print {
  const seconds = Math.floor(pictures.length / EDGE ** 2);
  const print = {
    seconds,
    hashes: Buffer.alloc(WINDOWS.length * seconds * HASH),
    mirrored: Buffer.alloc(WINDOWS.length * seconds * HASH),
  };
  for (const [w, table] of TABLES.entries())
    for (let i = 0; i < seconds; i++) {
      const found = waves(pictures.subarray(i * EDGE ** 2, (i + 1) * EDGE ** 2), table);
      if (found === null) continue;
      const at = (w * seconds + i) * HASH;
      bits(found, print.hashes.subarray(at, at + HASH));
      // A mirror turns every odd sideways wave upside down and leaves the others.
      const turned = found.map((s, k) => ((WAVES[k]?.u ?? 0) % 2 === 1 ? -s : s));
      bits(turned, print.mirrored.subarray(at, at + HASH));
    }
  return print;
}
/** The bits of the odd sideways waves; the first wave is the last digit. */
const ODD = BigInt(
  `0b${WAVES.map(({ u }) => u % 2)
    .toReversed()
    .join("")}`,
);
/** `mirrored` from stored hashes alone: three or four bits a second off, because the strengths are gone. */
export function mirror(hashes: Buffer): Buffer {
  const turned = Buffer.from(hashes);
  for (let at = 0; at < hashes.length; at += HASH) {
    const one = hashes.readBigUInt64LE(at);
    if (one !== 0n) turned.writeBigUInt64LE(one ^ ODD, at);
  }
  return turned;
}
/** The print of the video whose small pictures lie in this folder. */
export const fingerprint = async (dir: string): Promise<Print> =>
  printOf(await readFile(join(dir, PRINT_FILE)));

/** Four pieces of 16 bits a second: two prints that share many are worth a closer look. */
export function bands(hashes: Buffer): number[] {
  const all = new Set<number>();
  for (let at = 0; at + HASH <= hashes.length; at += HASH) {
    if (hashes.readBigUInt64LE(at) === 0n) continue;
    for (let piece = 0; piece < 4; piece++)
      all.add(piece * 65_536 + hashes.readUInt16LE(at + 2 * piece));
  }
  return [...all];
}
