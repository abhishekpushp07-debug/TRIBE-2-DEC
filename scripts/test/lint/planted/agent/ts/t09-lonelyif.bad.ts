export function pick(a: number, b: number): number {
  let out = 3;
  if (a > 0) {
    out = 1;
  } else {
    if (b > 0) {
      out = 2;
    }
  }
  return out;
}
