export function both(a: boolean, b: boolean): string {
  let out = "none";
  if (a) {
    if (b) {
      out = "ab";
    }
  }
  return out;
}
