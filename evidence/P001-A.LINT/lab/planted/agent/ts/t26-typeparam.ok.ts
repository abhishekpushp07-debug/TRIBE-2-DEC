export function firstOf<T>(xs: readonly T[]): T | undefined {
  return xs[0];
}
