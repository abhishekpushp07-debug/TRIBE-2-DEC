export function total(items: readonly number[]): number {
  // The supplier sends amounts in paise, so the sum is in paise too.
  return items.reduce((a, b) => a + b, 0);
}
