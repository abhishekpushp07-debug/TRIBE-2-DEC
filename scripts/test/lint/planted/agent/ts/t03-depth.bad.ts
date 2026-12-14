export function deep(items: readonly number[]): number {
  let n = 0;
  for (const a of items) {
    if (a > 0) {
      if (a > 10) {
        if (a > 100) {
          n += a;
        }
      }
    }
  }
  return n;
}
