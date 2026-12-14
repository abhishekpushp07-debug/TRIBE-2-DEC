export type Toggle = { kind: "on" } | { kind: "off" };
export function flip(t: Toggle): Toggle {
  switch (t.kind) {
    case "on":
      return { kind: "off" };
    case "off":
      return { kind: "on" };
  }
}
