// VD-711.02. A sound print: 32 bits for a moment. Each says of two neighbouring bands between 300 and 1,900 Hz whether the
// gap between them grew or fell in half a second. A quieter copy or a lower bitrate leaves nearly all of them alone.
import { note, type Places } from "./closer";

/** Samples a second: enough for what is looked at, and no more. The media worker writes them with this filter into SOUND_FILE. */
export const RATE = 4096;
export const SOUND_FILTER = `aresample=${RATE},aformat=sample_fmts=s16:channel_layouts=mono`;
export const SOUND_FILE = "print.s16";

/** One look takes a quarter of a second; sixteen looks begin in a second. Every fourth is stored: a new file brings all
 * sixteen of its own, so that one of them always begins where a stored one does. */
const SIZE = 1024;
const STEP = RATE / 16;
const BACK = 8;
const STORED = 4;
const BANDS = 33;
const BAND = Array.from({ length: BANDS + 1 }, (_, i) =>
  Math.round((300 * (1900 / 300) ** (i / BANDS) * SIZE) / RATE),
);
/** A band that is weaker than this share of the strongest is only noise, and counts as this strong. */
const FLOOR = 0.001;
/** Below this average swing of the samples it is quiet. */
const QUIET = 30;
const WORD = 4;

const HANN = Float64Array.from(
  { length: SIZE },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE),
);
const COS = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
const SIN = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / SIZE));
const TURNED = Uint16Array.from({ length: SIZE }, (_, i) => {
  let turned = 0;
  for (let bit = 1; bit < SIZE; bit *= 2) turned = turned * 2 + Number((i & bit) !== 0);
  return turned;
});

interface Wave {
  re: Float64Array;
  im: Float64Array;
}
/** One step of the transform: pairs `half` apart, for the k-th wave of each group. */
function cross({ re, im }: Wave, half: number, k: number): void {
  const c = COS[(k * SIZE) / 2 / half] ?? 0;
  const s = SIN[(k * SIZE) / 2 / half] ?? 0;
  for (let i = k; i < SIZE; i += 2 * half) {
    const x = re[i + half] ?? 0;
    const y = im[i + half] ?? 0;
    const a = x * c + y * s;
    const b = y * c - x * s;
    const p = re[i] ?? 0;
    const q = im[i] ?? 0;
    re[i] = p + a;
    im[i] = q + b;
    re[i + half] = p - a;
    im[i + half] = q - b;
  }
}
const strength = ({ re, im }: Wave, from: number, to: number): number => {
  let sum = 0;
  for (let k = from; k < to; k++) sum += (re[k] ?? 0) ** 2 + (im[k] ?? 0) ** 2;
  return sum;
};
/** How strong each band is. */
function bandsOf(wave: Wave): Float64Array {
  for (let half = 1; half < SIZE; half *= 2) for (let k = 0; k < half; k++) cross(wave, half, k);
  const out = new Float64Array(BANDS);
  for (const m of out.keys()) out[m] = strength(wave, BAND[m] ?? 0, BAND[m + 1] ?? 0);
  const floor = FLOOR * Math.max(...out);
  return out.map((e) => Math.max(e, floor));
}
/** The bands of the quarter of a second after `from`; null when it is quiet. */
function listen(samples: Int16Array, from: number): Float64Array | null {
  const wave = { re: new Float64Array(SIZE), im: new Float64Array(SIZE) };
  let power = 0;
  for (let i = 0; i < SIZE; i++) {
    const s = samples[from + i] ?? 0;
    power += s * s;
    wave.re[TURNED[i] ?? 0] = s * (HANN[i] ?? 0);
  }
  return power < SIZE * QUIET ** 2 ? null : bandsOf(wave);
}

interface Moment {
  word: number;
  /** The bits that nearly fell the other way. */
  weak: number[];
}
function moment(now: Float64Array, was: Float64Array): Moment {
  const gaps = Array.from({ length: BANDS - 1 }, (_, m) => {
    const [a, b, c, d] = [now[m] ?? 0, now[m + 1] ?? 0, was[m] ?? 0, was[m + 1] ?? 0];
    return { m, gap: a - b - (c - d), of: a + b + c + d };
  });
  let word = 0;
  for (const { m, gap } of gaps) if (gap > 0) word |= 1 << m;
  const close = gaps.filter(({ gap }) => gap !== 0);
  close.sort((a, b) => Math.abs(a.gap) / a.of - Math.abs(b.gap) / b.of);
  return { word, weak: close.slice(0, 2).map(({ m }) => m) };
}

export interface Sound {
  /** Four words a second, zero where it is quiet. This is what is kept. */
  stored: Buffer;
  /** All sixteen. */
  words: Int32Array;
  places: Places;
}
export function soundOf(samples: Int16Array): Sound {
  const seconds = Math.round(samples.length / RATE);
  const words = new Int32Array((seconds * RATE) / STEP);
  const places: Places = new Map();
  const seen: (Float64Array | null)[] = [];
  for (let i = 0; i < words.length; i++) {
    const now = listen(samples, i * STEP);
    const was = seen[i - BACK] ?? null;
    seen.push(now);
    if (now === null || was === null) continue;
    const { word, weak } = moment(now, was);
    words[i] = word;
    note(places, { word, weak, place: i });
  }
  const stored = Buffer.alloc((words.length / STORED) * WORD);
  for (let i = 0; i < words.length / STORED; i++)
    stored.writeInt32BE(words[i * STORED] ?? 0, i * WORD);
  return { stored, words, places };
}
