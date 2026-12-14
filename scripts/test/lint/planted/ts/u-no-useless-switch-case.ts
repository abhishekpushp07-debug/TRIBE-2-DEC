export function code(name: string): number {
  switch (name) {
    case "a":
      return 1;
    case "b":
    default:
      return 0;
  }
}
