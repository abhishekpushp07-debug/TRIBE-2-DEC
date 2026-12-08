// P004 (REQ-1320, D-143): an exact sliding-window limiter. Each key keeps the times of its accepted requests in the last
// window (at most `limit` of them), so no rolling window ever holds more than `limit` accepted requests: there is no 2×
// burst at a window edge. Keys are bounded (least recently used goes first).
import type { Clock } from "./clock";
export class SlidingLimiter {
  private keys = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number, private maxKeys: number, private clock: Clock) {}
  get size(): number { return this.keys.size; }
  /** Seconds until `key` could be accepted (0 = now), without recording anything. */
  peek(key: string): number {
    const now = this.clock.now().getTime();
    const log = (this.keys.get(key) ?? []).filter((t) => t > now - this.windowMs);
    return log.length >= this.limit ? Math.max(1, Math.ceil((log[0]! + this.windowMs - now) / 1000)) : 0;
  }
  /** Returns 0 when accepted, otherwise the seconds until a slot frees up. */
  hit(key: string): number {
    const now = this.clock.now().getTime();
    let log = this.keys.get(key);
    if (log) this.keys.delete(key);
    log = (log ?? []).filter((t) => t > now - this.windowMs);
    this.keys.set(key, log);
    while (this.keys.size > this.maxKeys) this.keys.delete(this.keys.keys().next().value as string);
    if (log.length >= this.limit) return Math.max(1, Math.ceil((log[0]! + this.windowMs - now) / 1000));
    log.push(now);
    return 0;
  }
}
