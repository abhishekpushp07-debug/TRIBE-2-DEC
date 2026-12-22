// VD-424.02 (plan 07): the ranking gets a short time. When it fails again and again it is left alone, tried once a second, and
// taken back at its first good answer. Every process decides for itself.
import { systemClock } from "@tribe/policy";
import { log } from "../../log";

const FAILURES = 20;
const RETRY_MS = 1_000;

interface Settings {
  /** The longest wait for one answer, in milliseconds. */
  readonly budget: number;
  readonly now?: () => number;
  readonly say?: (msg: "feed_ranking_off" | "feed_ranking_on", more: { reason: string }) => void;
}
export class Breaker {
  private readonly settings: Required<Settings>;
  private failures = 0;
  private tryAt = 0;
  constructor(settings: Settings) {
    this.settings = { now: () => systemClock.now().getTime(), say: log, ...settings };
  }

  /** The answer of `work`, or `instead` when it failed, came too late, or is not asked for now. */
  async run<T>(work: () => Promise<T>, instead: () => T): Promise<T> {
    const now = this.settings.now();
    if (this.failures >= FAILURES) {
      if (now < this.tryAt) return instead();
      this.tryAt = now + RETRY_MS;
    }
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, fail) => {
      timer = setTimeout(() => {
        fail(new Error("too late"));
      }, this.settings.budget);
    });
    try {
      const value = await Promise.race([work(), late]);
      if (this.failures >= FAILURES) this.settings.say("feed_ranking_on", { reason: "answered" });
      this.failures = 0;
      return value;
    } catch (error) {
      this.failed(now, error);
      return instead();
    } finally {
      clearTimeout(timer);
    }
  }

  private failed(now: number, error: unknown): void {
    this.failures += 1;
    if (this.failures !== FAILURES) return;
    this.tryAt = now + RETRY_MS;
    const reason = error instanceof Error ? error.message : "error";
    this.settings.say("feed_ranking_off", { reason });
  }
}
