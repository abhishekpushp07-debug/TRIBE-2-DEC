export function total(items: readonly number[]): number {
  // const doubled = items.map((x) => x * 2);
  const sum = items.reduce((a, b) => a + b, 0);
  // if (sum > 10) {
  //   return sum;
  // }
  return sum;
}
