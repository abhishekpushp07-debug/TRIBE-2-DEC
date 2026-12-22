// VD-711.04. Where two videos show the same pictures: ten seconds nearly whole, or thirty for the most part.
import { HASH, type Print, WINDOWS } from "./print";

/** Of 64 bits. Two different pictures differ in about 28; hardly any two in fewer than 16. */
const NEAR = 13;
/** A stretch of `length` seconds in which `hits` are alike. `scenes`: how many different pictures it must hold, so that one
 * still card is no proof. */
export interface Rule {
  length: number;
  hits: number;
  scenes: number;
}
const TEN: Rule = { length: 10, hits: 9, scenes: 3 };
const RULES = [TEN, { length: 30, hits: 18, scenes: 4 }];
/** Which window of mine is held against which of theirs: whole and whole; mine is a crop; mine has a border; and the middles
 * alone, because a logo or a line of text sits at the edge. */
const VIEWS = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 0],
  [2, 0],
  [2, 2],
] as const;
/** Copies are played a little faster or slower to hide them. */
const SPEEDS = [1, 1.1, 1 / 1.1, 1.05, 1 / 1.05, 1.25, 0.8] as const;

export interface Overlap {
  /** Seconds from the start of each video. */
  at: number;
  otherAt: number;
  seconds: number;
  change: "same" | "mirrored" | "speed";
}

export function ones(n: number): number {
  let v = n - ((n >>> 1) & 0x5555_5555);
  v = (v & 0x3333_3333) + ((v >>> 2) & 0x3333_3333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f_0f0f, 0x0101_0101) >>> 24;
}
/** One window's pictures, two words each. */
type Row = Uint32Array;
function rowsOf(hashes: Buffer): Row[] {
  const size = hashes.length / WINDOWS.length;
  return WINDOWS.map((_, w) =>
    Uint32Array.from({ length: size / 4 }, (__, i) => hashes.readUInt32LE(w * size + 4 * i)),
  );
}
const secondsOf = (row: Row): number => (4 * row.length) / HASH;
/** Bits by which second i of a differs from b's second j. A flat picture is all zero and far from everything. */
function gaps(a: Row, b: Row): (i: number, j: number) => number {
  return (i, j) => {
    const [x, y, p, q] = [a[2 * i] ?? 0, a[2 * i + 1] ?? 0, b[2 * j] ?? 0, b[2 * j + 1] ?? 0];
    return (x | y) === 0 || (p | q) === 0 ? 64 : ones(x ^ p) + ones(y ^ q);
  };
}

/** Which second of mine shows which second of theirs, one second early or late included. */
interface Grid {
  mine: number;
  theirs: number;
  near: Uint8Array;
}
function mark(grid: Grid, a: Row, b: Row): void {
  const [wide, gap] = [grid.theirs + 2, gaps(a, b)];
  for (let at = 0; at < grid.mine * grid.theirs; at++) {
    const [i, j] = [Math.floor(at / grid.theirs), at % grid.theirs];
    if (gap(i, j) <= NEAR) grid.near.fill(1, i * wide + j, i * wide + j + 3);
  }
}
function gridOf(mine: Row[], theirs: Row[]): Grid {
  const [m, t] = [
    secondsOf(mine[0] ?? new Uint32Array()),
    secondsOf(theirs[0] ?? new Uint32Array()),
  ];
  const grid = { mine: m, theirs: t, near: new Uint8Array(m * (t + 2)) };
  for (const [w, v] of VIEWS) {
    const [a, b] = [mine[w], theirs[v]];
    if (a && b) mark(grid, a, b);
  }
  return grid;
}

/** The number of the scene each second of mine lies in. */
function scenes(row: Row): number[] {
  const gap = gaps(row, row);
  let n = 0;
  return Array.from({ length: secondsOf(row) }, (_, i) => {
    if (i > 0 && gap(i, i - 1) > NEAR) n++;
    return n;
  });
}

interface Line {
  hits: number[];
  scene: number[];
}
/** The stretches of one rule's length that satisfy it, by their first second. */
function passing({ hits, scene }: Line, rule: Rule): number[] {
  const { length } = rule;
  let sum = 0;
  return hits.flatMap((hit, end) => {
    sum += hit - (hits[end - length] ?? 0);
    const from = end - length + 1;
    const seen = (scene[end] ?? 0) - (scene[from] ?? 0) + 1;
    const enough = sum >= rule.hits && seen >= rule.scenes;
    return from >= 0 && enough ? [from] : [];
  });
}
/** First second and end of everything that satisfies a rule, cut to the first and last hit. */
export function stretch(line: Line, rules: Rule[]): { from: number; to: number } | null {
  const spans = rules.flatMap((rule) =>
    passing(line, rule).map((from) => ({ from, to: from + rule.length })),
  );
  if (spans.length === 0) return null;
  const from = Math.min(...spans.map((s) => s.from));
  const to = Math.max(...spans.map((s) => s.to));
  const { hits } = line;
  // One second alone at an edge is chance: the stretch begins and ends where three in a row are alike, if anywhere.
  const sure = hits.map((hit, i) => hit * (hits[i + 1] ?? 0) * (hits[i + 2] ?? 0));
  const [first, last] = [sure.indexOf(1, from), sure.lastIndexOf(1, to - 3)];
  if (first === -1 || last < first)
    return { from: hits.indexOf(1, from), to: hits.lastIndexOf(1, to - 1) + 1 };
  return { from: first, to: last + 3 };
}

interface Way {
  speed: number;
  shift: number;
}
/** Which seconds of mine show theirs when laid on it this way. */
function lay({ mine, theirs, near }: Grid, { speed, shift }: Way): { hits: number[]; sum: number } {
  const hits: number[] = [];
  let sum = 0;
  for (let i = 0; i < mine; i++) {
    const j = Math.round(shift + i * speed);
    const inside = j >= 0 && j < theirs;
    const hit = inside ? (near[i * (theirs + 2) + j + 1] ?? 0) : 0;
    sum += hit;
    hits.push(hit);
  }
  return { hits, sum };
}
/** The most hits in any ten seconds. */
function densest(hits: number[]): number {
  let [sum, most] = [0, 0];
  for (const [end, hit] of hits.entries()) {
    sum += hit - (hits[end - TEN.length] ?? 0);
    most = Math.max(most, sum);
  }
  return most;
}
const ways = ({ mine, theirs }: Grid): Way[] =>
  SPEEDS.flatMap((speed) => {
    const first = Math.floor(-mine * speed);
    return Array.from({ length: theirs - first }, (_, i) => ({ speed, shift: first + i }));
  });

/** Where two files show the same; else the most seconds alike within ten, of the nine that make a match. */
export type Answer = { where: Overlap } | { where: null; most: number };
type Found = Answer & {
  /** Seconds that are alike. */
  sure: number;
};
function found(grid: Grid, way: Way, scene: number[]): Found {
  const { hits, sum } = lay(grid, way);
  const s = sum < TEN.hits ? null : stretch({ hits, scene }, RULES);
  if (!s) return { where: null, most: sum === 0 ? 0 : densest(hits), sure: 0 };
  const where = {
    at: s.from,
    otherAt: Math.max(0, Math.round(way.shift + s.from * way.speed)),
    seconds: s.to - s.from,
    change: way.speed === 1 ? "same" : "speed",
  } as const;
  return { where, sure: hits.slice(s.from, s.to).reduce((a, b) => a + b, 0) };
}
/** The way with the most seconds alike; of equal ones the plainest, which comes first. */
function best(mine: Row[], theirs: Row[]): Answer {
  const [grid, scene] = [gridOf(mine, theirs), scenes(mine[0] ?? new Uint32Array())];
  let first: Found = { where: null, most: 0, sure: 0 };
  for (const way of ways(grid)) {
    const next = found(grid, way, scene);
    const nearer = next.where === null && first.where === null && next.most > first.most;
    if (next.sure > first.sure || nearer) first = next;
  }
  return first.where === null ? { where: null, most: first.most } : { where: first.where };
}

export function overlap(mine: Print, theirs: Buffer): Answer {
  const other = rowsOf(theirs);
  const straight = best(rowsOf(mine.hashes), other);
  if (straight.where !== null) return straight;
  const turned = best(rowsOf(mine.mirrored), other);
  if (turned.where !== null) return { where: { ...turned.where, change: "mirrored" } };
  return { where: null, most: Math.max(straight.most, turned.most) };
}
