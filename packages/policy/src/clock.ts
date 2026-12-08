// P004 Q/R (REQ-1315): the Clock port. API and worker read time only through a Clock; tests move it exactly.
// Storage is UTC (timestamptz); IST (UTC+05:30, no DST) appears only at the display edge.
export interface Clock { now(): Date }
export const systemClock: Clock = { now: () => new Date() };
export class TestClock implements Clock {
  private t: number;
  constructor(start: Date | string) { this.t = new Date(start).getTime(); }
  now(): Date { return new Date(this.t); }
  set(at: Date | string): void { this.t = new Date(at).getTime(); }
  advance(ms: number): void { this.t += ms; }
}
const IST_MS = 330 * 60_000;
/** "2026-12-08 18:00 IST" for display. */
export function formatIST(d: Date): string { return new Date(d.getTime() + IST_MS).toISOString().slice(0, 16).replace("T", " ") + " IST"; }
/** Parse a wall-clock IST time ("2026-12-08 18:00") into the UTC instant to store. */
export function fromIST(wall: string): Date {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?$/.exec(wall);
  if (!m) throw new Error("fromIST: want YYYY-MM-DD HH:MM");
  return new Date(new Date(`${m[1]}T${m[2]}:${m[3] ?? "00"}Z`).getTime() - IST_MS);
}
