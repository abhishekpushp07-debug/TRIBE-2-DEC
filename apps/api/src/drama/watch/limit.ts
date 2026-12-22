// How much and how often: budgets kept in memory for one key (a viewer, an address), and the beat of the phones.
import { systemClock } from "@tribe/policy";

/** Milliseconds, by the one clock of the service. */
export const now = (): number => systemClock.now().getTime();

/**
 * How many seconds of play a phone waits before it sends its next record. Every answer says it, so 60 in place of 30 halves the calls
 * within two minutes. WATCH_EVERY_S is where it starts; the steps of a full house set it for this process.
 */
export const pace = { every: 30 };

export class Budget {
  private readonly span: number;
  private readonly most: number;
  private window = 0;
  private recent = new Map<string, number>();
  private older = new Map<string, number>();

  /** `span` in seconds. At most twice `most` keys are remembered; when it is full, the older half is forgotten. */
  constructor(span: number, most: number) {
    this.span = span;
    this.most = most;
  }

  /** Books `n` for the key and answers 0, or books nothing and answers the seconds until the next window. */
  take(key: string, n: number, limit: number): number {
    const at = now() / 1000;
    this.turn(Math.floor(at / this.span));
    const used = (this.recent.get(key) ?? this.older.get(key) ?? 0) + n;
    if (used > limit) return Math.max(1, Math.ceil((this.window + 1) * this.span - at));
    this.recent.set(key, used);
    return 0;
  }

  /** Takes back what was booked at this time (ms) for work that was not done, while the same window runs. */
  giveBack(key: string, n: number, at: number): void {
    if (Math.floor(at / 1000 / this.span) !== this.window) return;
    const used = this.recent.get(key) ?? this.older.get(key) ?? 0;
    this.recent.set(key, Math.max(0, used - n));
  }

  private turn(window: number): void {
    if (window !== this.window) {
      this.window = window;
      this.recent = new Map();
      this.older = new Map();
    } else if (this.recent.size >= this.most) {
      this.older = this.recent;
      this.recent = new Map();
    }
  }
}
