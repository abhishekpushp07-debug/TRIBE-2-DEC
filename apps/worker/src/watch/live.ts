// VD-913: the loop behind the live page. Every 15 seconds each figure is measured on its own and stored with the moment at which it
// was true; every closed minute is split once; the finished picture also goes to the watcher outside.
import type { Config } from "@tribe/policy";
import { codeOf } from "../outbox";
import type { Keeper } from "./days";
import { openOutside, tellOutside } from "./live-out";
import { readings } from "./live-readings";
import { keepLive, splitMinute } from "./live-splits";
import type { Every } from "./loop";
import { asWorker } from "./tx";

const STEP_MS = 15_000;
const HOUR_MS = 3_600_000;
// The API's own statements end within 5 seconds, so what arrived before that is in the table. When another worker has just measured,
// this one waits for its next turn.
const TURN = `select (now() - interval '5 seconds')::text as cut
  where not exists (select from app.live_figures where figure = 'viewers' and at > now() - interval '17 seconds')`;
const store = (reading: string) => `
insert into app.live_figures as f (figure, minute, value, basis, at)
  select r.figure, date_trunc('minute', r.at), r.value, r.basis, r.at from (${reading}) r (figure, value, basis, at)
on conflict (figure, minute) do update set value = excluded.value, basis = excluded.basis, at = excluded.at where excluded.at > f.at`;

/** The figures over the minute that ends at `cut`. One that cannot be measured is named in the log and leaves the others alone. */
export async function measure(keeper: Keeper, cut: string, room = 0): Promise<void> {
  for (const [figure, reading] of Object.entries(readings(room)))
    await asWorker(keeper.pool, keeper.worker, async (c) => {
      await c.query("set local enable_seqscan = off; set local work_mem = '64MB'");
      await c.query(store(reading), [cut]);
    }).catch((error: unknown) => {
      keeper.log("live_reading_error", { figure, code: codeOf(error) });
    });
}

export function liveLoops(every: Every, keeper: Keeper, cfg: Config): void {
  const outside = openOutside(cfg);
  const room = Number(cfg.DATABASE_ROOM_GB);
  if (!Number.isFinite(room) || room < 0) throw new Error("Invalid DATABASE_ROOM_GB");
  every("live", STEP_MS, async () => {
    const turn = await asWorker(keeper.pool, keeper.worker, (c) => c.query<{ cut: string }>(TURN));
    for (const { cut } of turn.rows) {
      await measure(keeper, cut, room);
      await splitMinute(keeper);
      if (outside) await tellOutside(keeper, outside);
    }
    return false;
  });
  every("live_keep", HOUR_MS, async () => {
    await keepLive(keeper);
    return false;
  });
}
