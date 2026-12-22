// VD-705.02: a change of the law, entered by the operator: a new dated row from a coming day on. Older rows and cases stay.
import type { Outbox } from "./tx";

interface Change {
  category: string;
  hours: number;
  /** The first day of the new clock, by the calendar of India. */
  from: string;
  by: string;
  /** The law it comes from. */
  reason: string;
}
const ADD = "select app.change_clock($1, $2, make_interval(hours => $3), $4) as version";
const AUDIT = `insert into app.audit_log (actor_kind, actor_ref, action, subject, detail)
  values ('operator', $1, 'clock.change', $2, jsonb_build_object('version', $3::int, 'from', $4::text, 'hours', $5::int, 'reason', $6::text))`;
export async function changeClock(
  outbox: Outbox,
  { category, hours, from, by, reason }: Change,
): Promise<{ category: string; version: number }> {
  if (!Number.isInteger(hours) || hours < 1) throw new Error("a clock runs whole hours");
  return outbox.tx("ops.change-clock", async (c) => {
    const { rows } = await c.query<{ version: number }>(ADD, [category, from, hours, reason]);
    const version = rows[0]?.version ?? 0;
    await c.query(AUDIT, [by, category, version, from, hours, reason]);
    return { category, version };
  });
}
