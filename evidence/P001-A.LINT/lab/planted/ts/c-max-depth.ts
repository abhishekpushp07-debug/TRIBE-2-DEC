export function deep(rows: readonly (readonly number[])[]): number {
  let hits = 0;
  for (const row of rows) {
    for (const cell of row) {
      if (cell > 0) {
        if (cell % 2 === 0) {
          hits += cell;
        }
      }
    }
  }
  return hits;
}
