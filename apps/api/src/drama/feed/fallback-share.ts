// VD-424.08 (plan 07): staff hear once that many viewers get the plain feed, with the share of them, and once that it is over.
// Both lines are alarms by their names (ruling 69); the reader of the alarms joins those of several processes.
import { log } from "../../log";
import { Breaker } from "./breaker";

const LOOK_MS = 10_000;
/** A tenth of the answers wakes somebody. Fewer than twenty say nothing, so they are counted with the next. */
const MANY = 0.1;
const FEW = 20;

type Say = (
  msg: "feed_fallback" | "feed_fallback_over",
  more: { share: number; answers: number },
) => void;
export class FallbackShare {
  private readonly say: Say;
  private answers = 0;
  private plain = 0;
  private on = false;
  private timer: NodeJS.Timeout | undefined;
  constructor(say: Say = log) {
    this.say = say;
  }

  /** One more answer. The first starts the looks, which never keep the process alive. */
  count(fallback: boolean): void {
    this.timer ??= setInterval(() => {
      this.look();
    }, LOOK_MS).unref();
    this.answers += 1;
    this.plain += Number(fallback);
  }

  look(): void {
    const { answers, plain } = this;
    if (answers < FEW) return;
    [this.answers, this.plain] = [0, 0];
    const share = Number((plain / answers).toFixed(2));
    if (share >= MANY === this.on) return;
    this.on = !this.on;
    this.say(this.on ? "feed_fallback" : "feed_fallback_over", { share, answers });
  }
}

type Answered = <T extends { readonly fallback: boolean }>(
  work: () => Promise<T>,
  instead: () => T,
) => Promise<T>;
/** The breaker of the ranking with its answers counted. `budget`: the longest wait for one, in milliseconds. */
export function counted(budget: number): Answered {
  const [breaker, share] = [new Breaker({ budget }), new FallbackShare()];
  return async (work, instead) => {
    const answer = await breaker.run(work, instead);
    share.count(answer.fallback);
    return answer;
  };
}
