// VD-913.10: the line of one figure over the hour, and what happened on it. A minute that nobody measured is a gap and not a zero.
import type {
  ReadLiveAnswer,
  ReadLiveMark,
} from "../../../../packages/contracts/src/client.gen.ts";

const HOUR_MS = 3_600_000;
/** How long each line is, and how far apart its points stand. */
const LINES: Record<string, { long: number; step: number }> = {
  hour: { long: HOUR_MS, step: 60_000 },
  fortnight: { long: 14 * 24 * HOUR_MS, step: HOUR_MS },
  year: { long: 366 * 24 * HOUR_MS, step: 24 * HOUR_MS },
};
const HOUR = { long: HOUR_MS, step: 60_000 };
export const WIDE = 1000;
export const HIGH = 100;
const DRAWN = ["viewers", "success", "start_p95", "stalls", "errors"] as const;
export type Drawn = (typeof DRAWN)[number];
export const isDrawn = (name: string): name is Drawn => DRAWN.some((one) => one === name);
interface Point {
  at: number;
  value: number;
}
export interface Line {
  /** What an SVG path draws, in a box of `WIDE` by `HIGH`. */
  path: string;
  low: number;
  high: number;
  /** The worst moment; of the viewers the fullest. */
  peak: Point | undefined;
}

const pointsOf = ({ line }: ReadLiveAnswer, name: Drawn): Point[] =>
  line.flatMap((point) => {
    const value = point[name];
    return typeof value === "number" ? [{ at: Date.parse(point.at), value }] : [];
  });
export function lineOf(picture: ReadLiveAnswer, name: Drawn): Line {
  const { long, step } = LINES[picture.range] ?? HOUR;
  const from = Date.parse(picture.now) - long;
  const points = pointsOf(picture, name);
  const values = points.map(({ value }) => value);
  const fewer = name === "success"; // is worse
  const [low, high] = fewer ? [Math.min(99, ...values), 100] : [0, Math.max(1, ...values)];
  const drawn = points.map(({ at, value }, i) => {
    const joined = at - (points[i - 1]?.at ?? 0) < 1.5 * step;
    const x = Math.round((WIDE * (at - from)) / long);
    const y = Math.round(HIGH - (HIGH * (value - low)) / (high - low));
    return joined ? `L${x} ${y}` : `M${x} ${y}h0`;
  });
  const worst = fewer ? Math.min(...values) : Math.max(...values);
  const peak = points.find(({ value }) => value === worst);
  return { path: drawn.join(""), low, high, peak };
}

export interface Group {
  /** Where the first and the last of them stand, from 0 to `WIDE`. */
  from: number;
  to: number;
  marks: ReadLiveMark[];
}
/** Marks that stand nearer than a twelfth of the line are one. */
const NEAR = 12;
export function groupsOf({ marks, range, now }: ReadLiveAnswer): Group[] {
  const { long } = LINES[range] ?? HOUR;
  const start = Date.parse(now) - long;
  const groups: Group[] = [];
  for (const mark of marks) {
    const place = Math.round((WIDE * (Date.parse(mark.at) - start)) / long);
    const last = groups.at(-1);
    if (last !== undefined && place - last.to < WIDE / NEAR) {
      last.marks.push(mark);
      last.to = place;
    } else {
      groups.push({ from: place, to: place, marks: [mark] });
    }
  }
  return groups;
}
