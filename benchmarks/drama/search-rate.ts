// Calls sent on a timetable, whether or not the earlier ones are answered, as people send them; and what they took, each from
// the moment it was due. Every load script of the feed, the search and home sends through this (VD-425.09).
import { cpus, loadavg } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { p95 } from "../../db/test/feed-scale.ts";

export interface Rate {
  /** Calls a second, and for how many seconds. */
  rate: number;
  seconds: number;
  /** Beyond so many that wait none is sent: the server is behind, and more of them would only measure this program. */
  open?: number;
}
export interface Measured {
  calls: number;
  failed: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  slowest_ms: number;
  /** What the first call that broke off said. */
  broke: string | undefined;
  /** Calls that were answered in each second. */
  answered_per_second: number;
  load: string;
}
const TICK = 10;

const tenth = (ms = 0) => Math.round(ms * 10) / 10;

class Calls {
  private readonly took: number[] = [];
  private readonly open = new Set<Promise<void>>();
  private readonly start = performance.now();
  private readonly plan: Required<Rate>;
  private readonly send: (n: number) => Promise<boolean>;
  private sent = 0;
  private failed = 0;
  private broke: string | undefined;
  constructor(plan: Rate, send: (n: number) => Promise<boolean>) {
    this.plan = { open: 400, ...plan };
    this.send = send;
  }
  /** Sends the calls that are due by now; answers for how many seconds this has been going on. */
  due(): number {
    const ms = performance.now() - this.start;
    for (; this.sent < Math.floor((ms * this.plan.rate) / 1000); this.sent += 1) {
      if (this.open.size >= this.plan.open) {
        this.failed += 1;
        continue;
      }
      const call = this.one(this.sent);
      this.open.add(call);
      void call.finally(() => this.open.delete(call));
    }
    return ms / 1000;
  }
  /** Its time begins when it is due, so a program that falls behind its own timetable hides nothing. */
  private async one(n: number): Promise<void> {
    const due = this.start + (n * 1000) / this.plan.rate;
    try {
      if (!(await this.send(n))) this.failed += 1;
    } catch (error) {
      this.failed += 1;
      this.broke ??= String(error);
    }
    this.took.push(performance.now() - due);
  }
  async result(): Promise<Measured> {
    await Promise.all(this.open);
    const sorted = this.took.toSorted((a, b) => a - b);
    return {
      calls: this.sent,
      failed: this.failed,
      broke: this.broke,
      p50_ms: tenth(sorted[Math.floor(sorted.length / 2)]),
      p95_ms: tenth(p95(sorted)),
      p99_ms: tenth(sorted[Math.ceil(sorted.length * 0.99) - 1]),
      slowest_ms: tenth(sorted.at(-1)),
      answered_per_second: tenth((sorted.length * 1000) / (performance.now() - this.start)),
      load: `${loadavg()[0]?.toFixed(1) ?? "?"} on ${cpus().length} processors`,
    };
  }
}

/** `send(n)` answers whether call number n went well. */
export async function steady(plan: Rate, send: (n: number) => Promise<boolean>): Promise<Measured> {
  const calls = new Calls(plan, send);
  while (calls.due() < plan.seconds) await sleep(TICK);
  return calls.result();
}
