export function shallow(items: readonly number[]): number {
  let n = 0;
  for (const a of items) {
    if (a > 100) {
      n += a;
    }
  }
  return n;
}
