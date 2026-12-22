// Rounds that keep the safety tables true (VD-703, VD-704, VD-707).
import type { Clock } from "@tribe/policy";
import type { Outbox } from "../outbox";
import type { Log } from ".";

/** A held mark that is missing is set; one without a reason is only named: this check never makes anything public. */
export async function checkHolds(outbox: Outbox, log: Log): Promise<void> {
  const { rows } = await outbox.tx("safety.holds", (c) =>
    c.query<{ ids: string[] }>("select app.check_holds() as ids"),
  );
  for (const drama of rows.flatMap((r) => r.ids)) log("held_without_reason", { drama });
}

// The year for an appeal is over; the words of a case live 180 days after its decision.
const CLOSE = `update app.cases c set state = 'closed' where c.state = 'decided' and c.decided_at < $1::timestamptz - interval '366 days'
  and not exists (select from app.appeals a where a.case_id = c.id and a.outcome is null)`;
export async function closeOld(outbox: Outbox, clock: Clock): Promise<void> {
  await outbox.tx("safety.close", (c) => c.query(CLOSE, [clock.now()]));
  await outbox.tx("safety.words", (c) => c.query("select app.forget_words($1)", [clock.now()]));
}
