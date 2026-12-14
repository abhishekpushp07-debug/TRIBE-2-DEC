export function each(xs: readonly number[]): void {
  for (const x of xs) {
    if (x > 0) {
      console.log(x);
      console.log(x * 2);
    }
  }
}
