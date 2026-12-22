// VD-221, D-240. The nudity check behind one small interface. Whatever goes wrong here ends as "a person looks at it".
import type { Taken } from "./frames.ts";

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
  /** Milliseconds of every picture that is not clean. */
  marked: number[];
  /** The judge did not answer for every picture. */
  away: boolean;
}
export const POLICY = "2026-12-22"; // the thresholds below; change both together
export const CLEAN = 0.2;

export function verdictOf(frames: readonly Scored[]): Verdict["verdict"] {
  const pair = frames.some(({ score }, i) => score >= 0.7 && (frames[i + 1]?.score ?? 0) >= 0.7);
  if (pair || frames.some(({ score }) => score >= 0.9)) return "block";
  return frames.length > 0 && frames.every(({ score }) => score < CLEAN) ? "pass" : "review";
}

/** Rejects when the time is up, even if the judge never answers. */
export function inTime<T>(answer: Promise<T>, ms: number): Promise<T> {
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

/** By time, and a picture that was shown twice counts once, with its worse score. */
function inOrder(shown: Scored[]): Scored[] {
  const worst = new Map<number, number>();
  for (const { ms, score } of shown) worst.set(ms, Math.max(score, worst.get(ms) ?? 0));
  return [...worst].map(([ms, score]) => ({ ms, score })).sort((a, b) => a.ms - b.ms);
}

export interface Bench {
  see: (rgb: Uint8Array) => Promise<void>;
  verdict: (taken: Taken) => Verdict;
}
/** Scores pictures one by one as they come out of the video, and never throws: whatever goes wrong leaves a doubt. */
export function judging(judge: Judge, ms = 30_000): Bench {
  const scores: number[] = [];
  let away = false;
  return {
    see: async (rgb: Uint8Array): Promise<void> => {
      if (away) return;
      try {
        const score = await inTime(judge.score(rgb), ms);
        if (!(score >= 0 && score <= 1)) throw new Error("not a score");
        scores.push(score);
      } catch {
        away = true; // a crash, a time-out or no model: everything after it is unseen
      }
    },
    verdict: ({ times, complete }: Taken): Verdict => {
      const scored = inOrder(scores.map((score, i) => ({ ms: times[i] ?? 0, score })));
      const answer = verdictOf(scored);
      const frames = scored.toSorted((a, b) => b.score - a.score).slice(0, 10);
      const whole = complete && !away && scores.length === times.length;
      return {
        verdict: answer === "pass" && !whole ? "review" : answer,
        worst: frames[0]?.score ?? 0,
        frames,
        marked: scored.filter(({ score }) => score >= CLEAN).map(({ ms: at }) => at),
        away,
      };
    },
  };
}
