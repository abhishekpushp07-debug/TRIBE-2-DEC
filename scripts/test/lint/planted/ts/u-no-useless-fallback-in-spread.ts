export function merge(extra: { a?: number } | undefined): { a?: number } {
  return { ...(extra || {}) };
}
