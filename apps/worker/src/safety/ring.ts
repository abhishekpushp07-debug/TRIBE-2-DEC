// VD-705: rings the phones of the person whom an alert calls, by day and by night. A row is taken for a minute before the call, so
// a dead sender or a killed worker leaves it for the next try, and both send under the case's own tag. It changes no case.
import type { Clock } from "@tribe/policy";
import { DEAD, handOver, type Phone, type Supplier } from "../social/sender";
import type { Outbox } from "./tx";
import type { Log } from ".";

interface Call {
  case_id: string;
  kind: string;
  n: number;
}
// A call that nobody needs any more ends here: somebody else has the case, or it is closed.
const TAKE = `with due as (select a.case_id, a.kind, a.n from app.case_alerts a where a.ring_at <= $1 order by a.ring_at, a.case_id limit 100 for update skip locked),
    taken as (update app.case_alerts a set ring_at = case when case a.kind when 'second' then c.second_by is not null and c.state = 'acknowledged'
        when 'appeal' then c.state = 'appealed' else c.state in ('open', 'acknowledged') and coalesce(c.owner_id = a.to_id, true) end
        then $1::timestamptz + interval '1 minute' end
      from due, app.cases c where (a.case_id, a.kind, a.n) = (due.case_id, due.kind, due.n) and c.id = a.case_id returning a.*)
  select t.case_id, t.kind, t.n, t.ring_at is not null as wanted, coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'key_id', d.key_id, 'sealed', d.token_sealed,
      'tag', 'case:' || t.case_id, 'data', jsonb_build_object('kind', 'case', 'case_id', t.case_id, 'alert', t.kind))) filter (where d.id is not null), '[]') as phones
    from taken t left join app.devices d on t.ring_at is not null and d.account_id = t.to_id and app.phone_live(d) group by t.case_id, t.kind, t.n, t.ring_at`;
const RUNG = `update app.case_alerts a set ring_at = null, sent_at = case when x.sent then $1::timestamptz end
  from jsonb_to_recordset($2) x(case_id uuid, kind text, n smallint, sent boolean) where (a.case_id, a.kind, a.n) = (x.case_id, x.kind, x.n)`;

/** Takes the calls that are due and hands them over; how many there were. */
async function ringSome(outbox: Outbox, now: Date, { rings, log }: Ringing): Promise<number> {
  const { rows } = await outbox.tx("social", (c) =>
    c.query<Call & { wanted: boolean; phones: Phone[] }>(TAKE, [now]),
  );
  const calls = rows.filter((row) => row.wanted);
  if (calls.length === 0) return rows.length;
  const { sent, dead } = await handOver(
    rings,
    calls.flatMap((call) => call.phones),
  );
  const heard = new Set(sent.map(({ id, tag }) => tag + id));
  const done = calls.map(({ case_id, kind, n, phones }) => {
    const reached = phones.filter(({ id, tag }) => heard.has(tag + id)).length;
    return { case_id, kind, n, phones: phones.length, reached, sent: reached > 0 };
  });
  // A phone whose address this worker cannot open waits for one that can.
  const over = done.filter((call) => call.sent || call.phones === 0);
  await outbox.tx("social", async (c) => {
    await c.query(RUNG, [now, JSON.stringify(over)]);
    await c.query(DEAD, [dead]);
  });
  for (const { case_id, kind, reached } of over)
    log("case_rung", { case: case_id, kind, phones: reached });
  return rows.length;
}
export interface Ringing {
  rings: Supplier;
  log: Log;
}
export async function ringPhones(outbox: Outbox, clock: Clock, ringing: Ringing): Promise<void> {
  while ((await ringSome(outbox, clock.now(), ringing)) > 0);
}
