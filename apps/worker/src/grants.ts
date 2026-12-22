// VD-117.14 (plan 07): the operator's command that takes back every grant of a drama the platform removed. Each small step is a
// commit of its own and is followed by a rest as long as the step, so the records of what is being watched never wait for it.
import { setTimeout as sleep } from "node:timers/promises";
import type { Outbox } from "./safety/tx";

const STEP = 100;
/** Away because of a rule or the law: no drama that is on show, or that its creator hid. */
const REMOVED = "select from app.departures where id = $1 and reason in ('rules', 'legal')";
/** One step at a time in the whole database: two dramas with the same holders would lock them in different orders. */
const ALONE = "select pg_advisory_xact_lock(hashtextextended('take-back', 0))";
const TAKE = `update app.grants set revoked_at = now(), why = 'drama removed' where id = any(array(
  select id from app.grants where drama_id = $1 and revoked_at is null order by id limit ${STEP} for update))`;
const NOTE = `insert into app.audit_log (actor_kind, actor_ref, action, subject, detail)
  values ('operator', $1, 'grants.take_back', $2, jsonb_build_object('reason', $3::text))`;

interface Order {
  drama: string;
  by: string;
  reason: string;
}
/** How many were taken back. Stopped half way, the same command goes on where it was. */
export async function takeBackAll(outbox: Outbox, { drama, by, reason }: Order): Promise<number> {
  await outbox.tx("grants.take_back", async (c) => {
    if ((await c.query(REMOVED, [drama])).rowCount !== 1)
      throw new Error("this drama is not removed");
    await c.query(NOTE, [by, drama, reason]);
  });
  let taken = 0;
  for (let last = STEP; last === STEP;) {
    const start = performance.now();
    last = await outbox.tx("grants.take_back", async (c) => {
      await c.query(ALONE);
      return (await c.query(TAKE, [drama])).rowCount ?? 0;
    });
    taken += last;
    await sleep(performance.now() - start);
  }
  return taken;
}
