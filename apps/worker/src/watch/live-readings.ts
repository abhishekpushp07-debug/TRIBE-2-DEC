// VD-913.01 to .03: the nine figures of the live page, each a statement of its own over the minute that ends at $1. A statement
// without a row means that its source is silent.
const FROM = "$1::timestamptz - interval '60 seconds'";
const dayOf = (moment: string) => `((${moment}) at time zone 'Asia/Kolkata')::date`;
const ARRIVED = `at >= ${FROM} and at < $1::timestamptz and day between ${dayOf(FROM)} and ${dayOf("$1::timestamptz")}`;
/** Records that arrived in that minute and tell of it: a play of yesterday that reaches us only now is nobody who watches now. */
export const SPAN = `${ARRIVED} and happened > $1::timestamptz - interval '150 seconds'`;
/** A guest who signed in within that time is one person with the account. */
export const PERSON = `left join app.watch_joins j on j.guest_id = e.viewer_id
  and j.joined_ms > (extract(epoch from $1::timestamptz) * 1000)::bigint - 180000`;
/** A play broke when its last word in that minute was "failed": one that failed at one supplier and began at the next did not. */
export const FAILED =
  "coalesce(max(happened) filter (where outcome = 'failed') >= max(happened), false)";
const CALLS = `app.live_calls where slot >= ${FROM} and slot < $1::timestamptz`;
/** A minute without one record is an empty minute only when the API processes tell of themselves and took none; else we do not know. */
const ALIVE = `having exists (select from app.watch_events where ${ARRIVED})
  or (select sum(records) = 0 from ${CALLS})`;

/** Figure, value, of how many, true at. `room`: the size of the database's disk in GB, 0 when nobody has set it. */
export const readings = (room: number): Record<string, string> => ({
  viewers: `select 'viewers', count(*)::numeric, null::bigint, $1::timestamptz from (select from app.watch_events e ${PERSON}
    where ${SPAN} and watched_ms > 0 group by coalesce(j.account_id, e.viewer_id)) p ${ALIVE}`,
  success: `select 'success', 100.0 * count(*) filter (where not failed) / nullif(count(*), 0), count(*), $1::timestamptz
    from (select ${FAILED} as failed from app.watch_events
      where ${SPAN} and (start_ms is not null or outcome = 'failed') group by viewer_id, play) p ${ALIVE}`,
  start: `select unnest(array['start_p50', 'start_p95']),
      unnest(coalesce(percentile_disc(array[0.5, 0.95]) within group (order by start_ms), '{null, null}'))::numeric, count(*), $1::timestamptz
    from (select max(start_ms) as start_ms from app.watch_events where ${SPAN} and start_ms is not null group by viewer_id, play) p ${ALIVE}`,
  stalls: `select 'stalls', 100.0 * sum(stall_ms) / nullif(sum(watched_ms + stall_ms), 0), sum(watched_ms) / 1000, $1::timestamptz
    from app.watch_events where ${SPAN} ${ALIVE}`,
  errors: `select 'errors', 100.0 * sum(errors) / nullif(sum(calls), 0), sum(calls), $1::timestamptz from ${CALLS} having count(*) > 0`,
  queue: `select 'queue', coalesce(extract(epoch from $1::timestamptz - min(run_after)), 0), count(*), $1::timestamptz
    from app.outbox_events where state = 'queued' and run_after < $1::timestamptz`,
  orders: `select 'orders', count(*), extract(epoch from min(c.due_at) - $1::timestamptz)::bigint, $1::timestamptz
    from app.legal_orders o join app.cases c on c.id = o.case_id where c.state in ('open', 'acknowledged')`,
  room: `select 'room', 100.0 * size / (${room} * 1073741824.0), size, $1::timestamptz
    from pg_database_size(current_database()) size where ${room} > 0`,
  money: `select 'money', sum(spent), null::bigint, min(at) from app.spend_days d (day, item, spent) where day = ${dayOf("$1::timestamptz")} having count(*) > 0`,
});
