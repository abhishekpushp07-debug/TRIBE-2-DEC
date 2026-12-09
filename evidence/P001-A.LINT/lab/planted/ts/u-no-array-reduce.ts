export function doubled(xs: readonly number[]): number[] {
  return xs.reduce<number[]>((acc, x) => {
    acc.push(x * 2);
    return acc;
  }, []);
}
