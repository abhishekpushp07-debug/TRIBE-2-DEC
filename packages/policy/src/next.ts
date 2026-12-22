// VD-409 (plan 07): what comes after an episode. The drama page carries the order, so a phone asks nobody. The phone's own copy
// of this function holds to the same examples: test/next.json.

export interface EpisodeOrder {
  /** Episodes 1 to this one are free. */
  readonly free: number;
  /** The numbers that are out, as runs from one to another, in order. A number between two runs is away. */
  readonly released: readonly (readonly [from: number, to: number])[];
  /** When the next episode comes out, if that is known. */
  readonly next_at: string | null;
}
export type Next =
  /** `away`: the numbers passed over, to be named and not hidden. */
  | { readonly kind: "play" | "locked"; readonly number: number; readonly away: number[] }
  | { readonly kind: "soon"; readonly at: string }
  | { readonly kind: "end" };

/** `opened`: the numbers this viewer has access to beside the free ones, or "all". */
export function nextEpisode(
  { free, released, next_at }: EpisodeOrder,
  after: number,
  opened: readonly number[] | "all",
): Next {
  const run = released.find(([, to]) => to > after);
  if (!run) return next_at === null ? { kind: "end" } : { kind: "soon", at: next_at };
  const number = Math.max(run[0], after + 1);
  const away = Array.from({ length: number - after - 1 }, (_, i) => after + 1 + i);
  const open = number <= free || opened === "all" || opened.includes(number);
  return { kind: open ? "play" : "locked", number, away };
}
