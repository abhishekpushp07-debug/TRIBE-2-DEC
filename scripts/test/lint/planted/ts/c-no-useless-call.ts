function twice(n: number): number {
  return n * 2;
}
export const four = twice.call(undefined, 2);
