// Cases near their time wake a person (VD-705). The row is the alert; the log line is what the watch on the logs rings on.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "../outbox";
import type { Log } from ".";

const DUE = `insert into app.case_alerts (case_id, kind, at)
  select c.id, k.kind, $1 from app.cases c cross join lateral (values
      ('unowned', c.opened_at + interval '5 minutes', c.owner_id is null and c.rank <= 3),
      ('acknowledge', c.acknowledge_by - interval '1 hour', c.state = 'open'),
      ('half', c.opened_at + (c.due_at - c.opened_at) / 2, true),
      ('last', c.due_at - interval '15 minutes', true),
      ('late', c.due_at, true)) as k(kind, at, applies)
   where c.state in ('open', 'acknowledged') and k.applies and k.at <= $1
  on conflict do nothing returning case_id, kind, (select rank from app.cases where id = case_id) as rank`;

export async function alertCases(outbox: Outbox, clock: Clock, log: Log): Promise<void> {
  const alerts = await outbox.tx("safety.alerts", async (c) => {
    const r = await c.query<{ case_id: string; kind: string; rank: number }>(DUE, [clock.now()]);
    return r.rows;
  });
  for (const a of alerts) log("case_alert", { case: a.case_id, kind: a.kind, rank: a.rank });
}
