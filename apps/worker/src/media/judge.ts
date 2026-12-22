// VD-221, D-240. The nudity check behind one small interface. Whatever goes wrong here ends as "a person looks at it".
import type { Frames } from "./frames.ts";

export interface Judge {
  /** Model and version, stored with every verdict. */
  readonly name: string;
  /** How sure the model is that this 384x384 RGB picture shows nudity, 0 to 1. */
  score(rgb: Uint8Array): Promise<number>;
}
export interface Scored {
  ms: number;
  score: number;
}
export interface Verdict {
  verdict: "pass" | "review" | "block";
  worst: number;
  /** The worst pictures first, for the person who decides. */
  frames: Scored[];
}
export const POLICY = "2026-12-22"; // the thresholds below; change both together
export const CLEAN = 0.2;

export function verdictOf(frames: readonly Scored[]): Verdict["verdict"] {
  const pair = frames.some(({ score }, i) => score >= 0.7 && (frames[i + 1]?.score ?? 0) >= 0.7);
  if (pair || frames.some(({ score }) => score >= 0.9)) return "block";
  return frames.length > 0 && frames.every(({ score }) => score < CLEAN) ? "pass" : "review";
}

/** Rejects when the time is up, even if the judge never answers. */
function inTime<T>(answer: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("the judge ran out of time"));
    }, ms);
  });
  return Promise.race([answer, late]).finally(() => {
    clearTimeout(timer);
  });
}

/** Scores the frames in order into `scored`, which keeps what was seen when the judge fails half way. */
async function scoreAll(judge: Judge, frames: Frames, scored: Scored[]): Promise<void> {
  for (const [i, ms] of frames.times.entries()) {
    const score = await judge.score(await frames.pixels(i));
    if (!(score >= 0 && score <= 1)) throw new Error("not a score");
    scored.push({ ms, score });
  }
}

export async function judgeFrames(judge: Judge, frames: Frames, ms: number): Promise<Verdict> {
  const scored: Scored[] = [];
  let whole = frames.complete;
  try {
    await inTime(scoreAll(judge, frames, scored), ms);
  } catch {
    whole = false; // a crash, a time-out or no model: what is unseen is in doubt
  }
  const verdict = verdictOf(scored);
  const worst = scored.toSorted((a, b) => b.score - a.score).slice(0, 10);
  return {
    verdict: verdict === "pass" && !whole ? "review" : verdict,
    worst: worst[0]?.score ?? 0,
    frames: worst,
  };
}
