export function isPositive(n: number): boolean {
  return n > 0 ? true : false;
}
export function nameOr(name: string, fallback: string): string {
  return name ? name : fallback;
}
