// VD-420 (plan 07): the one formula. It turns the inputs of a drama into its place in the feed (score) and in trending
// (trend). It asks no clock and no dice: the same inputs always give the same numbers.

/** The columns of app.rank_inputs the formula reads. */
export interface Inputs {
  readonly episodes: number;
  readonly viewers_7: number;
  readonly viewers_28: number;
  readonly went_on_28: number;
  readonly shares_28: number;
  readonly hearts_28: number;
  readonly hides_28: number;
  readonly day_viewers: number;
  readonly usual_viewers: number | null;
}
/** Raise it with every change below, so that stored scores are made again. */
export const FORMULA = 1;
/** Going on to the next episode counts most; a hide weighs as much as five people who went on. */
const WEIGHT = { wentOn: 0.6, held: 0.3, hearts: 0.1, hides: 3 };

const Z = 1.96; // 95% sure
/** The value a share `good` of `all` is at least, for as few people as these (Wilson): 3 of 3 stands below 600 of 1,000. */
export function safe(good: number, all: number): number {
  if (all <= 0) return 0;
  const part = Math.min(good, all) / all;
  const middle = part + Z ** 2 / (2 * all);
  const reach = Z * Math.sqrt((part * (1 - part)) / all + (Z / (2 * all)) ** 2);
  return Math.max(0, (middle - reach) / (1 + Z ** 2 / all));
}

/** How well a drama holds those who see it. Watching is measured against its own length, so long and short ones are equal. */
function quality(i: Inputs): number {
  const people = i.viewers_28;
  const held = i.shares_28 / Math.max(1, i.episodes);
  const good =
    WEIGHT.wentOn * safe(i.went_on_28, people) +
    WEIGHT.held * safe(held, people) +
    WEIGHT.hearts * safe(i.hearts_28, people);
  return Math.max(0, good - WEIGHT.hides * safe(i.hides_28, people));
}

export const score = (i: Inputs): number => quality(i) * Math.log1p(i.viewers_7);

/** Against its own usual day, softened for small numbers, and never more than three times. A drama without a past has no rise. */
function rise({ day_viewers: day, usual_viewers: usual }: Inputs): number {
  if (usual === null) return 1;
  return Math.min(3, Math.max(0.5, (day + 10) / (usual + 10)));
}
export const trend = (i: Inputs): number => quality(i) * Math.log1p(i.day_viewers) * rise(i);
