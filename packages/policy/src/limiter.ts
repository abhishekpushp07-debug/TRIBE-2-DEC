// One counter per key and window (VD-121; amends D-143, which kept up to 1,200 times per key). A key's window starts at
// its first request, so a crowd that was refused does not come back in the same second. Across the edge of two windows a
// key can pass up to twice its limit. Keys are bounded: the least recently used goes first.
import type { Clock } from "./clock";
export class WindowLimiter {
  private keys = new Map<string, { used: number; until: number }>();
  constructor(private limit: number, private windowMs: number, private maxKeys: number, private clock: Clock) {}
  get size(): number { return this.keys.size; }
  /** Returns 0 when accepted, otherwise the seconds until the key's window ends. */
  hit(key: string): number {
    const now = this.clock.now().getTime();
    let entry = this.keys.get(key);
    if (entry) this.keys.delete(key);
    if (!entry || entry.until <= now) entry = { used: 0, until: now + this.windowMs };
    this.keys.set(key, entry);
    if (this.keys.size > this.maxKeys) this.keys.delete(this.keys.keys().next().value as string);
    if (entry.used >= this.limit) return Math.max(1, Math.ceil((entry.until - now) / 1000));
    entry.used += 1;
    return 0;
  }
  /** What hit() would answer, without counting the question. */
  peek(key: string): number {
    const now = this.clock.now().getTime();
    const entry = this.keys.get(key);
    return entry && entry.until > now && entry.used >= this.limit ? Math.max(1, Math.ceil((entry.until - now) / 1000)) : 0;
  }
  /** Takes one accepted hit back. */
  giveBack(key: string): void {
    const entry = this.keys.get(key);
    if (entry && entry.used > 0) entry.used -= 1;
  }
}
