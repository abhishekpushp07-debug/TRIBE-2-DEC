export function scan(rows: readonly (readonly number[])[], limit: number): number {
  return rows.flat().filter((cell) => cell > limit).reduce((sum, cell) => sum + (cell % 2 === 0 ? cell : -cell), 0);
}
