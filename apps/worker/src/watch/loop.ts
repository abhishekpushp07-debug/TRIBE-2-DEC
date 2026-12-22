// The worker's loops beside the outbox, run by `every` in main.ts: day partitions, the rollup, the edge's block list, and one line
// a minute for what stays open too long.
import type { Pool } from "pg";
import type { Clock } from "@tribe/policy";
import { listWatch } from "../edge/lines";
import { type Keeper, keepDays } from "./days";
import { bringLines, type Edge } from "./edge-purge";
import { roll, rollLess } from "./rollup";
import { asWorker } from "./tx";

/** `step` says whether more is waiting; what it throws is logged under the name, and it runs again after `ms`. */
type Every = (name: string, ms: number, step: () => Promise<boolean>) => void;
interface Late {
  behind: number;
  open: number;
  seconds: number;
}

const HOUR = 3_600_000;
const MINUTE = 60_000;
const ROLL_MS = 5_000;
/** Staff hear within a minute that our check at the edge has lost its block list (VD-304.05). */
const STATE_MS = 20_000;
// The age counts from the order itself, because every retry moves run_after. The second sweep of a takedown starts after half a
// minute and is asked about until the supplier has finished, so it has longer.
const LATE = `
select (select coalesce(extract(epoch from now() - min(done_to)), 0)::int from app.watch_rolls) as behind,
    count(*)::int as open, coalesce(extract(epoch from now() - min(created_at)), 0)::int as seconds
  from (select created_at, op_key from app.outbox_events where state = 'queued' and topic in ('edge.purge', 'edge.block')
    union all select created_at, op_key from app.outbox_events where state = 'leased' and topic in ('edge.purge', 'edge.block')) o
  where created_at < now() - case when op_key like '%:again' then interval '10 minutes' else interval '45 seconds' end`;

async function tellLate(pool: Pool, { worker, log }: Keeper): Promise<void> {
  const { rows } = await asWorker(pool, worker, (c) => c.query<Late>(LATE));
  const { behind, open, seconds } = rows[0] ?? { behind: 0, open: 0, seconds: 0 };
  if (behind > 600) log("watch_rollup_late", { seconds: behind });
  if (open > 0) log("edge_takedown_late", { open, seconds });
}

interface Watch extends Keeper {
  clock: Clock;
  /** Its connections belong to the takedowns: what tells that they are late must not wait behind the rollup. */
  edge: Edge;
}
export function watchLoops(every: Every, { clock, edge, ...keeper }: Watch): void {
  let kept = -Infinity;
  // Making the partitions of a day and counting in them at the same moment would wait for each other: the days go first.
  let started = (): void => undefined;
  const daysFirst = new Promise<void>((done) => (started = done));
  every("watch_days", MINUTE, async () => {
    const now = clock.now().getTime();
    if (now - kept < HOUR) return false;
    await keepDays(keeper).finally(started);
    kept = now;
    return false;
  });
  every("watch_roll", ROLL_MS, async () => {
    await daysFirst;
    try {
      return await roll(keeper.pool, keeper.worker);
    } catch (error) {
      await rollLess(keeper.pool, keeper.worker);
      throw error;
    }
  });
  every("watch_late", MINUTE, async () => {
    await tellLate(edge.pool, keeper);
    return false;
  });
  if (edge.list) every("edge_state", STATE_MS, listWatch(edge.list, keeper.log));
  if (!edge.purge || !edge.store) return;
  // A write that was given up can still arrive and put an old list over the new one: a minute later the list is right again.
  every("edge_list", MINUTE, async () => {
    const left = await bringLines(edge);
    if (left > 0) keeper.log("edge_list_full", { left });
    return false;
  });
}
