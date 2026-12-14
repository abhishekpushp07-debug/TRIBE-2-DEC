export function label(a: boolean, b: boolean): string {
  let out = "none";
  if (a) {
    out = "a";
  } else {
    if (b) {
      out = "b";
    }
  }
  return out;
}
