export function scan(rows: readonly (readonly number[])[], limit: number): number {
  let total = 0;
  for (const row of rows) {
    for (const cell of row) {
      if (cell > limit) {
        if (cell % 2 === 0) {
          total += cell;
        } else {
          total -= cell;
        }
      }
    }
  }
  return total;
}
