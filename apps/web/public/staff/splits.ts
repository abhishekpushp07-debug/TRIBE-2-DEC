// VD-913.04: where a fault is. A value stands out when far more goes wrong in it than with everybody else: at least twice their
// share, and more than four times what chance gives a group of its size.
import type { SplitLiveRow } from "../../../../packages/contracts/src/client.gen.ts";

const MEASURES = ["viewers", "success", "start_p95", "stalls"] as const;
export type Measure = (typeof MEASURES)[number];
/** Calls of the API are not split. */
export const isMeasure = (name: string): name is Measure => MEASURES.some((one) => one === name);
/** What went wrong in a row, and out of how much. Watching itself is never wrong. */
const WRONG: Record<Measure, (row: SplitLiveRow) => [wrong: number, of: number]> = {
  viewers: (row) => [0, row.people],
  success: (row) => [row.failed, row.tries],
  start_p95: (row) => [row.slow, row.starts],
  stalls: (row) => [row.stall_ms, row.watched_ms + row.stall_ms],
};
const CHANCE = 4;
const TWICE = 2;
/** Half a play in a hundred. */
const LEAST = 0.005;
const SHOWN = 5;

export interface Found {
  row: SplitLiveRow;
  /** The share of the measure in this group and among all others, in percent, as the page writes it. */
  here: number;
  others: number;
}
/** In percent: of the plays that begin it is what is left. */
const shown = (measure: Measure, share: number) =>
  100 * (measure === "success" ? 1 - share : share);

export const wholeOf = (rows: readonly SplitLiveRow[]): SplitLiveRow | undefined =>
  rows.find(({ way }) => way === "all");

/** One group beside all others, and how many times what chance gives it lies above them. */
function compare(
  whole: SplitLiveRow,
  row: SplitLiveRow,
  measure: Measure,
): Found & { far: number } {
  const [[wrong, of], [allWrong, all]] = [WRONG[measure](row), WRONG[measure](whole)];
  const [here, others, mean] = [wrong / of, (allWrong - wrong) / (all - of), allWrong / all];
  const chance = Math.sqrt(mean * (1 - mean) * (1 / row.people + 1 / (whole.people - row.people)));
  const above = here > Math.max(TWICE * others, others + LEAST);
  const far = above ? (here - others) / chance : 0;
  return { row, here: shown(measure, here), others: shown(measure, others), far };
}
/** The groups that stand out, the clearest first. */
export function standOuts(rows: readonly SplitLiveRow[], measure: Measure): Found[] {
  const whole = wholeOf(rows);
  if (whole === undefined) return [];
  return rows
    .filter(({ way, value }) => way !== "all" && value !== "other")
    .map((row) => compare(whole, row, measure))
    .filter(({ far }) => far > CHANCE)
    .sort((a, b) => b.far - a.far)
    .slice(0, SHOWN);
}
/** The share of one group, in percent; of the viewers it is their part of the whole. */
export function shareOf(
  rows: readonly SplitLiveRow[],
  row: SplitLiveRow,
  measure: Measure,
): number {
  if (measure === "viewers") return (100 * row.people) / (wholeOf(rows)?.people ?? row.people);
  const [wrong, of] = WRONG[measure](row);
  return shown(measure, of === 0 ? 0 : wrong / of);
}
