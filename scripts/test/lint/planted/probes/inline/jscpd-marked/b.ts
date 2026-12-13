/* jscpd:ignore-start */
export function second(values: number[]): number {
  let total = 0;
  total += values[0] * 1 + Math.max(values[0], 0);
  total += values[1] * 2 + Math.max(values[1], 1);
  total += values[2] * 3 + Math.max(values[2], 2);
  total += values[3] * 4 + Math.max(values[3], 3);
  total += values[4] * 5 + Math.max(values[4], 4);
  total += values[5] * 6 + Math.max(values[5], 5);
  total += values[6] * 7 + Math.max(values[6], 6);
  total += values[7] * 8 + Math.max(values[7], 7);
  total += values[8] * 9 + Math.max(values[8], 8);
  total += values[9] * 10 + Math.max(values[9], 9);
  total += values[10] * 11 + Math.max(values[10], 10);
  total += values[11] * 12 + Math.max(values[11], 11);
  total += values[12] * 13 + Math.max(values[12], 12);
  total += values[13] * 14 + Math.max(values[13], 13);
  return total;
}
/* jscpd:ignore-end */
