// Cases near their time call a person (VD-705), at any hour. This scan writes a row for each call and knows no sender (ring.ts), so
// a dead sender hides no case. The log line is what the watch on the logs rings on. A case nobody has taken calls one person
// after the other; one that somebody took reminds that person alone, just before its end.
import type { Clock } from "@tribe/policy";
import type { Supplier } from "../social/sender";
import type { Outbox } from "./tx";
import type { Log } from ".";
import { proveCases } from "./proof";
import { ringPhones } from "./ring";

// duty: today's people; the night runs from 23:00 to 08:00, as the quiet hours do, and has its own person. first: an urgent case
// that is still open to everybody calls after one minute, any other after five. step: which person it is (app.on_duty).
const DUE = `with duty as (select case when extract(hour from x.here) between 8 and 22 then array[d.one, d.two, d.night] else array[d.night, d.one, d.two] end as ids
    from (select $1::timestamptz at time zone 'Asia/Kolkata' as here) x join app.duty_days d on d.day = (x.here - interval '8 hours')::date)
  insert into app.case_alerts (case_id, kind, n, at, to_id, ring_at)
  select x.id, x.kind, x.n, $1, x.who, case when x.who is not null then $1::timestamptz end from (
    select c.id, k.kind, k.n, case when c.owner_id is not null and k.kind <> 'second' then c.owner_id
        else app.on_duty(c, k.step, $1, (select ids from duty)) end as who
      from app.cases c join app.clocks l on l.category = c.category and l.version = c.clock_version
        left join app.legal_orders o on o.case_id = c.id
        cross join lateral (select c.owner_id is null as free, c.due_at - c.opened_at as whole, c.opened_at + case when c.rank = 1
          or (l.hide_first and not exists (select from app.restrictions r where r.case_id = c.id)) then interval '1 minute' else interval '5 minutes' end as first) t
        cross join lateral (select case c.rank when 1 then greatest(0, least(floor(extract(epoch from $1 - t.first) / 600), 999)) else 0 end::int as again) u
        cross join lateral (values
          ('unowned', u.again, u.again, t.first, t.free and c.rank <= 3),
          ('acknowledge', 0, 0, c.acknowledge_by - interval '4 hours', c.state = 'open'),
          ('half', 0, 0, c.opened_at + t.whole * 0.5, t.free),
          ('three_quarters', 0, 1, c.opened_at + t.whole * 0.75, t.free),
          ('last', 0, 2, c.due_at - interval '15 minutes', true),
          ('second', 0, 0, c.opened_at, c.second_by is not null),
          ('order', 0, 0, coalesce(o.created_at, c.opened_at) + interval '5 minutes', (o.case_id is not null or c.category = 'court_order') and cardinality(app.order_lacks(o)) > 0),
          ('late', 0, 3, c.due_at, true)) as k(kind, n, step, at, applies)
      where c.state in ('open', 'acknowledged') and k.applies and k.at <= $1
        and not exists (select from app.case_alerts a where a.case_id = c.id and a.kind = k.kind and a.n = k.n)) x
  on conflict do nothing returning case_id, kind, to_id is null as nobody, (select rank from app.cases where id = case_id) as rank`;
// One worker looks at a time; two would wait for each other's rows.
const ALONE = "select pg_try_advisory_xact_lock(hashtext('safety.alerts')) as mine";
// People, not reports: one person or phone counts once in a case.
const COUNT = `update app.cases c set reports = t.n from (
    select r.case_id, count(distinct coalesce(r.reporter_id, r.viewer_id, r.id)) as n from app.reports r
      join app.cases o on o.id = r.case_id where o.state in ('open', 'acknowledged') group by r.case_id) t
  where c.id = t.case_id and c.reports <> t.n`;

interface Alert {
  case_id: string;
  kind: string;
  nobody: boolean;
  rank: number;
}
async function alertCases(outbox: Outbox, clock: Clock, log: Log): Promise<void> {
  // The kind of job that may see who has a phone in front.
  const alerts = await outbox.tx("social", async (c) => {
    const { rows } = await c.query<{ mine: boolean }>(ALONE);
    return rows[0]?.mine === true ? (await c.query<Alert>(DUE, [clock.now()])).rows : [];
  });
  for (const a of alerts)
    log(a.nobody ? "case_alert_nobody" : "case_alert", {
      case: a.case_id,
      kind: a.kind,
      rank: a.rank,
    });
}
export interface Watch {
  log: Log;
  /** The way to the staff's phones. Without one the log line is the call. */
  rings?: Supplier;
}
/** The calls that are due are written first; then the phones ring. */
export async function watchCases(
  outbox: Outbox,
  clock: Clock,
  { log, rings }: Watch,
): Promise<void> {
  await alertCases(outbox, clock, log);
  await proveCases(outbox, clock);
  if (rings !== undefined) await ringPhones(outbox, clock, { rings, log });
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
