// VD-401, VD-403, VD-404, VD-420 (plan 07): what the feed does every minute: the ranking when there is something new to rank,
// the trials and the lists; and once a day what people watched next. A loop that fails says so and holds up no other.
import type { Clock } from "@tribe/policy";
import type { Every } from "../watch/loop";
import { buildFeed } from "./build";
import { refreshInputs } from "./inputs";
import { refreshLinks } from "./related";
import { runTrials } from "./trial";
import { type Desk, inWorker, indiaDay } from "./tx";

/** Up to when the rollup has counted, when that is five minutes more than the ranking knows or safety has taken somebody out. */
const DUE = `
select w.counted from (select min(done_to) as counted from app.watch_rolls) w left join app.rank_runs r on r.job = 'inputs'
where w.counted > $1::timestamptz - interval '5 minutes'
  and (r.counted_to is null or w.counted >= r.counted_to + interval '5 minutes' or exists (select from app.robots where not counted))`;
/** While the rollup is late every place stays; the numbers of an hour that is half counted would move them twice (VD-403.11). */
export async function rankDue(desk: Desk, now: Date): Promise<number> {
  const due = await inWorker(desk, (client) => client.query<{ counted: Date }>(DUE, [now]));
  const [row] = due.rows;
  return row ? refreshInputs(desk, row.counted) : 0;
}

export interface Feed {
  readonly desk: Desk;
  readonly clock: Clock;
  readonly log: (msg: string, fields?: Record<string, unknown>) => void;
}
export function feedLoops(every: Every, { desk, clock, log }: Feed): void {
  const minutely = (name: string, job: (now: Date) => Promise<unknown>) => {
    every(name, 60_000, async () => {
      await job(clock.now());
      return false;
    });
  };
  minutely("feed_inputs", (now) => rankDue(desk, now));
  minutely("feed_trials", (now) => runTrials(desk, now));
  minutely("feed", async (now) => {
    const versions = await buildFeed(desk, now);
    if (versions > 0) log("feed_built", { versions });
  });
  let linked = "";
  minutely("feed_links", async (now) => {
    if (linked !== indiaDay(now)) await refreshLinks(desk, now);
    linked = indiaDay(now);
  });
}
