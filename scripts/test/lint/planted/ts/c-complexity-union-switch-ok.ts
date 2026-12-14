export type Event = { kind: "k0" } | { kind: "k1" } | { kind: "k2" } | { kind: "k3" } | { kind: "k4" } | { kind: "k5" } | { kind: "k6" } | { kind: "k7" } | { kind: "k8" } | { kind: "k9" } | { kind: "k10" } | { kind: "k11" };
export function code(e: Event): number {
  switch (e.kind) {
    case "k0":
      return 0;
    case "k1":
      return 1;
    case "k2":
      return 2;
    case "k3":
      return 3;
    case "k4":
      return 4;
    case "k5":
      return 5;
    case "k6":
      return 6;
    case "k7":
      return 7;
    case "k8":
      return 8;
    case "k9":
      return 9;
    case "k10":
      return 10;
    case "k11":
      return 11;
  }
}
