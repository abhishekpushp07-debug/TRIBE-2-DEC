// Calls sent at a steady rate, whether or not the earlier ones are answered, as people send them; and what they took.
import { cpus, loadavg } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { p95 } from "../../db/test/feed-scale.ts";

export interface Rate {
  /** Calls a second, and for how many seconds. */
  rate: number;
  seconds: number;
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
/** Calls that wait beyond this are not sent: the server is behind, and more of them would only measure this program. */
const OPEN = 400;

const tenth = (ms = 0) => Math.round(ms * 10) / 10;

class Calls {
  private readonly took: number[] = [];
  private readonly open = new Set<Promise<void>>();
  private readonly start = performance.now();
  private readonly send: (n: number) => Promise<boolean>;
  private sent = 0;
  private failed = 0;
  private broke: string | undefined;
  constructor(send: (n: number) => Promise<boolean>) {
    this.send = send;
  }
  /** Sends the calls that are due by now at this rate; answers how long this has been going on. */
  due(rate: number): number {
    const ms = performance.now() - this.start;
    for (; this.sent < Math.floor((ms * rate) / 1000); this.sent += 1) {
      if (this.open.size >= OPEN) {
        this.failed += 1;
        continue;
      }
      const call = this.one(this.sent);
      this.open.add(call);
      void call.finally(() => this.open.delete(call));
    }
    return ms / 1000;
  }
  private async one(n: number): Promise<void> {
    const start = performance.now();
    try {
      if (!(await this.send(n))) this.failed += 1;
    } catch (error) {
      this.failed += 1;
      this.broke ??= String(error);
    }
    this.took.push(performance.now() - start);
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
export async function steady(
  { rate, seconds }: Rate,
  send: (n: number) => Promise<boolean>,
): Promise<Measured> {
  const calls = new Calls(send);
  while (calls.due(rate) < seconds) await sleep(TICK);
  return calls.result();
}
