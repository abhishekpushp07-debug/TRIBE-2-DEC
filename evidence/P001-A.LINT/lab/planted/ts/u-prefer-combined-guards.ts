export function check(a: number, b: number): string {
  if (a < 0) {
    return "bad";
  }
  if (b < 0) {
    return "bad";
  }
  return "ok";
}
