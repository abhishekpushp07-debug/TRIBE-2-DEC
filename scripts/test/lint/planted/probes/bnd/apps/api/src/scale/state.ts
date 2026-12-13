let hits = 0;
var misses = 0;
export const hit = (): number => (hits += 1) + misses;
