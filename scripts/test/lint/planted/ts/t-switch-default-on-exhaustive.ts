export type Shape = { kind: "circle"; r: number } | { kind: "square"; side: number } | { kind: "tri"; base: number; h: number };
export function area(s: Shape): number {
  switch (s.kind) {
    case "circle":
      return Math.PI * s.r * s.r;
    case "square":
      return s.side * s.side;
    case "tri":
      return (s.base * s.h) / 2;
    default:
      return 0;
  }
}
