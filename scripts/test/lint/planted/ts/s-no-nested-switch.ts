export function grid(a: number, b: number): string {
  switch (a) {
    case 1:
      switch (b) {
        case 1:
          return "11";
        case 2:
          return "12";
        default:
          return "1x";
      }
    case 2:
      return "2";
    default:
      return "x";
  }
}
