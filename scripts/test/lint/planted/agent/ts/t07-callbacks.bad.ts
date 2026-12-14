export function nest(xs: readonly number[]): number[][][][] {
  return xs.map((a) => [a].map((b) => [b].map((c) => [c].map((d) => d + 1))));
}
