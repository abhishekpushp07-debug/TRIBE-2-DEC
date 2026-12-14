export type User = { name: string };
export function greet(u: User): string {
  if (u) {
    return u.name;
  }
  return "none";
}
export function nameLength(u: User): number {
  return u.name?.length ?? 0;
}
function isText(v: unknown): v is string {
  return typeof v === "string";
}
export function check(s: string): boolean {
  return isText(s);
}
