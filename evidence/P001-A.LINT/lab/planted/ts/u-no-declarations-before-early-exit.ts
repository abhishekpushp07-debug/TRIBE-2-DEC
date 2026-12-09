export function scaled(a: number, ok: boolean): number {
  const doubled = a * 2;
  if (!ok) {
    return 0;
  }
  return doubled;
}
