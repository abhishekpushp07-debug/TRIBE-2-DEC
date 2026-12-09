export function each(xs: readonly number[]): void {
  for (const x of xs) {
    console.log(x);
    continue;
  }
}
