export function allPositive(xs: readonly number[]): boolean {
  return xs.length === 0 || xs.every((x) => x > 0);
}
