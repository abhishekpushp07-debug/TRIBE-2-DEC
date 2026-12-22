// Cases near their time wake a person (VD-705). The row is the alert; the log line is what the watch on the logs rings on.
// A case nobody has taken rings again and again; one that somebody took rings only just before its end.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "./tx";
import type { Log } from ".";

const DUE = `insert into app.case_alerts (case_id, kind, n, at)
  select c.id, k.kind, case when k.kind = 'unowned' and c.rank = 1 then least(floor(extract(epoch from $1 - k.at) / 600), 999) else 0 end, $1
    from app.cases c cross join lateral (values
      ('unowned', c.opened_at + case c.rank when 1 then interval '1 minute' else interval '5 minutes' end, c.owner_id is null and c.rank <= 3),
      ('acknowledge', c.acknowledge_by - interval '4 hours', c.state = 'open'),
      ('half', c.opened_at + (c.due_at - c.opened_at) * 0.5, c.owner_id is null),
      ('three_quarters', c.opened_at + (c.due_at - c.opened_at) * 0.75, c.owner_id is null),
      ('last', c.due_at - interval '15 minutes', true),
      ('second', c.opened_at, c.second_by is not null),
      ('late', c.due_at, true)) as k(kind, at, applies)
   where c.state in ('open', 'acknowledged') and k.applies and k.at <= $1
  on conflict do nothing returning case_id, kind, (select rank from app.cases where id = case_id) as rank`;
// People, not reports: one person or phone counts once in a case.
const COUNT = `update app.cases c set reports = t.n from (
    select r.case_id, count(distinct coalesce(r.reporter_id, r.viewer_id, r.id)) as n from app.reports r
      join app.cases o on o.id = r.case_id where o.state in ('open', 'acknowledged') group by r.case_id) t
  where c.id = t.case_id and c.reports <> t.n`;

export async function alertCases(outbox: Outbox, clock: Clock, log: Log): Promise<void> {
  const alerts = await outbox.tx("safety.alerts", async (c) => {
    const r = await c.query<{ case_id: string; kind: string; rank: number }>(DUE, [clock.now()]);
    return r.rows;
  });
  for (const a of alerts) log("case_alert", { case: a.case_id, kind: a.kind, rank: a.rank });
}
// An appeal has seven days. On the fifth somebody hears of one that is still open, once (VD-707.06). One whose decision ended
// another way has ended with it.
const RING = `update app.appeals set rang_at = $1 where outcome is null and rang_at is null and due_at - interval '2 days' <= $1
  returning id, case_id`;
export async function alertAppeals(outbox: Outbox, clock: Clock, log: Log): Promise<void> {
  await outbox.tx("safety.appeals", (c) => c.query("select app.end_appeals($1)", [clock.now()]));
  const { rows } = await outbox.tx("safety.appeals", (c) =>
    c.query<{ id: string; case_id: string | null }>(RING, [clock.now()]),
  );
  for (const a of rows) log("appeal_due", { appeal: a.id, case: a.case_id });
}
export async function countReports(outbox: Outbox): Promise<void> {
  await outbox.tx("safety.count", (c) => c.query(COUNT));
}
/** The staff log keeps a part for each coming month and one year of the past. */
export async function keepLog(outbox: Outbox): Promise<void> {
  await outbox.tx("safety.log", (c) => c.query("select app.staff_log_parts()"));
}
/** Once a minute the new lines of the staff log get their link. */
export async function linkLog(outbox: Outbox): Promise<void> {
  await outbox.tx("safety.log", (c) => c.query("select app.link_log()"));
}
