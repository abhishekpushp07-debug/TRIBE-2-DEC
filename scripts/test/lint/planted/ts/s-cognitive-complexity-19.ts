// Cognitive complexity 19 (each ternary inside three blocks adds 4) at complexity 7 and depth 3: no other rule fails it.
export function score(rows: readonly (readonly number[])[], limit: number): number {
  let total = 0;
  for (const row of rows) {
    for (const cell of row) {
      if (cell > 0) {
        total += cell > limit ? limit : cell;
        total -= cell % 2 === 0 ? 1 : 0;
        total *= total > 1000 ? 0.5 : 1;
      } else {
        total -= 1;
      }
    }
  }
  return total;
}
