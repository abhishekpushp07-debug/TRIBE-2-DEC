const cache = new Map<string, string>();
export const get = (k: string): string | undefined => cache.get(k);
