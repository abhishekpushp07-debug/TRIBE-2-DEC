export function maybe(x?: number): number | undefined {
  if (x === 0) {
    return undefined;
  }
  return x;
}
