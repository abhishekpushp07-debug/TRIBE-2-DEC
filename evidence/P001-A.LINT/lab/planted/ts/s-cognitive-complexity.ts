export function scan(rows: readonly (readonly number[])[], limit: number): number {
  let total = 0;
  for (const row of rows) {
    for (const cell of row) {
      if (cell > limit) {
        total += cell;
      } else if (cell < 0) {
        total -= cell;
      } else {
        total += 1;
      }
    }
    if (total > 100 && limit > 0) {
      break;
    }
  }
  return total;
}
