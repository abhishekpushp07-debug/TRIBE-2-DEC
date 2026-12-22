/** Whole percents of a poll that add up to 100: what rounding down leaves goes to the largest rests. Nobody voted: all 0. */
export function percent(votes: readonly number[] | null): number[] | null {
  if (votes === null) return null;
  const all = votes.reduce((sum, n) => sum + n, 0);
  if (all === 0) return votes.map(() => 0);
  const parts = votes.map((n) => ({ whole: Math.floor((n * 100) / all), rest: (n * 100) % all }));
  const left = 100 - parts.reduce((sum, { whole }) => sum + whole, 0);
  const more = parts.toSorted((a, b) => b.rest - a.rest).slice(0, left);
  return parts.map((part) => part.whole + (more.includes(part) ? 1 : 0));
}
