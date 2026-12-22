// VD-711.04, VD-712.05. Where two files hold the same sound: fifteen seconds of it.
import { ones, type Rule, stretch } from "./overlap";
import type { Sound } from "./sound";

const RULE: Rule = { length: 15, hits: 12, scenes: 1 };
/** Of the 128 bits of a second. Two different sounds differ in about 60. */
const NEAR = 32;
/** So many ways to lay one sound on the other are tried, those with the most equal words first. */
const WAYS = 5;

export interface Heard {
  /** Seconds from the start of each file. */
  at: number;
  otherAt: number;
  seconds: number;
}
/** How far mine begins after theirs, in sixteenths of a second: the ways in which words are equal. */
function ways({ places }: Sound, theirs: Int32Array): number[] {
  const votes = new Map<number, number>();
  for (const [i, word] of theirs.entries())
    for (const place of places.get(word) ?? [])
      votes.set(place - 4 * i, (votes.get(place - 4 * i) ?? 0) + 1);
  return [...votes]
    .sort((a, b) => b[1] - a[1])
    .slice(0, WAYS)
    .map(([way]) => way);
}
/** 1 for each second of theirs that sounds like mine. */
function alike({ words }: Sound, theirs: Int32Array, way: number): number[] {
  return Array.from({ length: theirs.length / 4 }, (_, second) => {
    let far = 0;
    for (let i = 4 * second; i < 4 * second + 4; i++) {
      const [a, b] = [words[way + 4 * i] ?? 0, theirs[i] ?? 0];
      far += a === 0 || b === 0 ? 32 : ones(a ^ b);
    }
    return Number(far <= NEAR);
  });
}
export function heard(mine: Sound, stored: Buffer): Heard | null {
  const theirs = Int32Array.from({ length: stored.length / 4 }, (_, i) =>
    stored.readInt32BE(4 * i),
  );
  let best: Heard | null = null;
  for (const way of ways(mine, theirs)) {
    const hits = alike(mine, theirs, way);
    const s = stretch({ hits, scene: hits.map(() => 0) }, [RULE]);
    if (s === null || s.to - s.from <= (best?.seconds ?? 0)) continue;
    const at = Math.max(0, Math.round(s.from + way / 16));
    best = { at, otherAt: s.from, seconds: s.to - s.from };
  }
  return best;
}
