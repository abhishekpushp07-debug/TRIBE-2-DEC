export function greet(name: string): string {
  if (name === null) return "anon";
  return name ?? "anon";
}
export function count(o: { readonly items: readonly string[] }): number {
  return o?.items.length;
}
