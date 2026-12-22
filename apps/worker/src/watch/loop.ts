// The watch loop of the worker: day partitions at the start and every hour, the rollup every minute until it has caught up.
import { setTimeout as sleep } from "node:timers/promises";
import type { Clock } from "@tribe/policy";
import { type Keeper, keepDays } from "./days";
import { roll, rollLess } from "./rollup";
import { asWorker } from "./tx";

const HOUR = 3_600_000;
const MINUTE = 60_000;
const LATE = "select extract(epoch from now() - min(done_to))::int as seconds from app.watch_rolls";

const describe = (error: unknown) => ({
  code: error instanceof Error && "code" in error ? String(error.code) : "error",
  error: error instanceof Error ? error.message : "error",
});

/** Counts until nothing closed is left, then says so when it is more than ten minutes behind. */
async function count({ pool, worker, log }: Keeper, ended: AbortSignal): Promise<void> {
  try {
    while (!ended.aborted && (await roll(pool, worker)));
  } catch (error) {
    log("watch_roll_error", describe(error));
    await rollLess(pool, worker);
  }
  const { rows } = await asWorker(pool, worker, (c) => c.query<{ seconds: number }>(LATE));
  const seconds = rows[0]?.seconds ?? 0;
  if (seconds > 600) log("watch_rollup_late", { seconds });
}

/** `stop` ends after the step in hand; a step is one transaction, so nothing is ever half counted. */
export function startWatch(keeper: Keeper & { clock: Clock }): { stop: () => Promise<void> } {
  const end = new AbortController();
  const ended = new Promise((done) => {
    end.signal.addEventListener("abort", done);
  });
  const now = () => keeper.clock.now().getTime();
  let kept = -Infinity;
  const days = async () => {
    if (now() - kept < HOUR) return;
    await keepDays(keeper);
    kept = now();
  };
  const failed = (error: unknown) => {
    keeper.log("watch_error", describe(error));
  };
  const loop = async () => {
    while (!end.signal.aborted) {
      await days().catch(failed);
      await count(keeper, end.signal).catch(failed);
      const wait = MINUTE - (now() % MINUTE) + 10_500; // ten seconds after the minute, when all of it has arrived
      await Promise.race([ended, sleep(wait, undefined, { ref: false })]);
    }
  };
  const done = loop();
  return {
    stop: () => {
      end.abort();
      return done;
    },
  };
}
