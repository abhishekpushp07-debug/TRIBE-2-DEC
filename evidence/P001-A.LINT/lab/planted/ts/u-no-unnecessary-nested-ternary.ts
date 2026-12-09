export function pick(a: boolean, b: boolean): string {
  return a ? (b ? "x" : "y") : "y";
}
