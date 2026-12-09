type S = { kind: "a" } | { kind: "b" } | { kind: "c" } | { kind: "d" } | { kind: "e" } | { kind: "f" } | { kind: "g" } | { kind: "h" } | { kind: "i" } | { kind: "j" };
export function show(s: S): string {
  switch (s.kind) {
    case "a": return "a";
    case "b": return "b";
    case "c": return "c";
    case "d": return "d";
    case "e": return "e";
    case "f": return "f";
    case "g": return "g";
    case "h": return "h";
    case "i": return "i";
    case "j": return "j";
  }
}
export function ok(a: boolean, b: boolean, c: boolean, d: boolean): number {
  if (a && b && c && d) return 1;
  return 0;
}
export function five(a: boolean, b: boolean, c: boolean, d: boolean, e: boolean): number {
  if (a && b && c && d && e) return 1;
  return 0;
}
