// Taking back what was given: a cut by staff, its end, and the time the edge needs to hear of it.
import type { SeededAccount } from "@tribe/fixtures";
import { sites } from "./play-lab.ts";
import { store } from "./edge-lab.ts";
import { edgeHandlers, engine, openPurge } from "./purge-lab.ts";
import { type Json, rowOf, rowsOf, wait, worker } from "./drama-lab.ts";

/** Staff cut a viewer off one drama or off everything, for some minutes or without end; the answer names the cut. */
export async function cut(who: SeededAccount, minutes?: number, drama?: string): Promise<string> {
  const { id } = await rowOf(
    `insert into app.pass_blocks (viewer_id, drama_id, case_ref, reason, until)
     values ($1, $2, 'CASE-9', 'SHARED_PASS', coalesce(now() + make_interval(mins => $3), 'infinity')) returning id`,
    [who.id, drama, minutes],
  );
  return String(id);
}
export const endCut = (id: string): Promise<Json> =>
  rowsOf("update app.pass_blocks set until = now() where id = $1", [id]);

/** Nothing from another test waits for the worker any more. */
export const nothingWaits = (): Promise<Json> =>
  rowsOf("update app.outbox_events set state = 'done' where state = 'queued'");
/** The worker does what waits, and both edges, which read one list every 5 seconds, have read it again. */
export async function heard(env = sites.bunny.env): Promise<void> {
  const stop = engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));
  await wait(6_500);
  await stop();
}
