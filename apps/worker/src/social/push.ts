// VD-519 to VD-521: pushes. One release row; this walks through its followers in pages and never writes a row per follower that it
// has nothing to tell. What goes out is a row of app.push_sends before it is sent and gone after, so a killed worker's page is
// sent again two minutes later under the same tag. The one row of push_control keeps all workers inside one pace.
import { openAddress, outbound } from "@tribe/policy";
import type { PoolClient } from "pg";
import type { Work } from "./counts";
import { phones, settle, tally } from "./messages";
import { ringing, safety } from "./notices";
import { type Going, lines, offer, retries } from "./offers";
import type { Phone, PushMessage, PushSender } from "./sender";

export interface Pushing {
  work: Work;
  send: PushSender;
  keys: string;
  /** Where the pictures lie: https://<edge host>. */
  edge?: string;
  /** How long one call to the supplier may take: far less than the lease of its page. */
  limit_ms?: number;
  /** Hears how many phones of a page have an address this worker cannot open. */
  unread?: (phones: number) => void;
  /** Hears once a day, over all workers, that the day's limit is reached. */
  full?: (limit: number) => void;
}
interface Control {
  pace: number;
  wait: number;
  day_limit: number;
  /** How many may still leave today. */
  left: number;
}
interface Release {
  episode_id: string;
  target: string;
  push_to: "drama" | "channel";
  push_after: string | null;
}
/** What one call sends. */
interface Page {
  sends: string[];
  phones: Phone[];
}

const TODAY = "($1::timestamptz at time zone 'Asia/Kolkata')::date";
const CONTROL = `select pace, greatest(0, ceil(extract(epoch from free_at - $1::timestamptz) * 1000))::int as wait, day_limit,
    greatest(0, day_limit - coalesce((select sent from app.push_days where day = ${TODAY}), 0))::int as left
  from app.push_control where not stopped for update`;
const FULL = `update app.push_days set full_at = $1 where day = ${TODAY} and full_at is null`;
// A page is a tenth of the pace, and the next one waits a little longer than its share: no second goes above the pace.
const PACED = `update app.push_control set free_at = $1::timestamptz + make_interval(secs => $2::float8 * 1.1 / pace)`;

// Of new releases the most followed drama starts first; then the release that waited longest for its last page comes next, so
// a star's million never blocks a small creator.
const NEXT = `select r.episode_id, r.push_to, r.push_after, case r.push_to when 'drama' then d.id else d.channel_id end as target
  from app.releases r join app.episodes e on e.id = r.episode_id join app.dramas d on d.id = r.drama_id
  where r.push in ('waiting', 'sending') and r.released_at > $1::timestamptz - interval '1 day'
    and e.state = 'published' and not e.held and d.state = 'published' and not d.held
  order by r.paged_at nulls first,
    (select t.n from app.target_counts t where t.target_id = d.id and t.metric = 'follows') desc nulls last, r.released_at limit 1`;
// Episodes out on the same day in India are one push: the first release that still stands walks, the others are skipped.
const BEGIN = `update app.releases r set push_day = coalesce(r.push_day, x.today), push = case when r.push = 'waiting' and exists (
    select from app.releases o join app.episodes e on e.id = o.episode_id join app.dramas d on d.id = e.drama_id
      where o.drama_id = r.drama_id and o.episode_id <> r.episode_id and o.push in ('sending', 'done') and o.push_day = x.today
        and e.state = 'published' and not e.held and d.state = 'published' and not d.held)
    then 'skipped' else 'sending' end
  from (select ($2::timestamptz at time zone 'Asia/Kolkata')::date as today) x where r.episode_id = $1 returning r.push`;
export const FOLLOWERS = `select account_id from app.marks
  where target_id = $1 and metric = 'follows' and ($2::uuid is null or account_id > $2) order by account_id limit $3`;
const ADVANCE = `update app.releases set push = $2, push_to = $3, push_after = $4, paged_at = $5 where episode_id = $1`;

/** The next followers of a release. Null: no release is on its way. */
async function walk(c: PoolClient, now: Date, size: number): Promise<Going | null> {
  const found = await c.query<Release>(NEXT, [now]);
  const [release] = found.rows;
  if (release === undefined) return null;
  const { episode_id, target, push_to, push_after } = release;
  const begun = await c.query<{ push: string }>(BEGIN, [episode_id, now]);
  if (begun.rows.some((row) => row.push === "skipped")) return { ids: [], dropped: 0 };
  const page = await c.query<{ account_id: string }>(FOLLOWERS, [target, push_after, size]);
  const people = page.rows.map((row) => row.account_id);
  const last = people[size - 1] ?? null; // a page that is not full is the last one
  const push = last === null && push_to === "channel" ? "done" : "sending";
  // Before the release moves on: what is done is no news any more, and the last page would wait for the evening.
  const going = await offer(c, { people, items: people.map(() => episode_id) }, now);
  await c.query(ADVANCE, [episode_id, push, last === null ? "channel" : push_to, last, now]);
  return going;
}

// A person whose line comes within the second is worth waiting for: at 08:00 the lines then leave evenly, not once a second.
const SOON = `select ceil(extract(epoch from min(t) - $1::timestamptz) * 1000)::int as ms from (
    select min(line_at) from app.push_people where line_at > $1 union all select min(again_at) from app.push_sends where again_at > $1) x(t)`;
async function soon(c: PoolClient, now: Date): Promise<number | null> {
  const { rows } = await c.query<{ ms: number | null }>(SOON, [now]);
  const ms = rows[0]?.ms ?? null;
  return ms === null || ms > 1000 ? null : Math.max(ms, 100);
}

/** What people wait for first: entries, what nobody confirmed, the lines that are due; then the followers of a release. */
const JOBS = [ringing, retries, lines, walk];
/** What goes out next. When the day's limit is reached all of it waits but account safety, and somebody hears of it once. */
async function next(
  c: PoolClient,
  now: Date,
  { rule, full }: { rule: Control } & Pick<Pushing, "full">,
): Promise<Going | null> {
  const size = Math.floor(rule.pace / 10);
  if (rule.left === 0) {
    const reached = await c.query(FULL, [now]);
    if (reached.rowCount === 1) full?.(rule.day_limit);
    return await safety(c, now, size);
  }
  for (const job of JOBS) {
    const going = await job(c, now, Math.min(size, rule.left));
    if (going !== null) return going;
  }
  return null;
}

/** One page of whatever is due, inside the pace. Null when nothing waits; a number is the wait in ms. */
async function take(c: PoolClient, now: Date, pushing: Pushing): Promise<Page | number | null> {
  const control = await c.query<Control>(CONTROL, [now]);
  const [rule] = control.rows;
  if (rule === undefined) return null;
  if (rule.wait > 0) return rule.wait;
  const going = await next(c, now, { rule, full: pushing.full });
  if (going === null) return await soon(c, now);
  await tally(c, now, { dropped: going.dropped });
  return { sends: going.ids, phones: await phones(c, going.ids, [now, pushing.edge ?? ""]) };
}

/** A supplier that never answers ends only its page, which goes out again when its lease ends. */
async function within<T>(ms: number, call: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, refuse) => {
    timer = setTimeout(() => {
      refuse(new Error(`push: no answer after ${String(ms)} ms`));
      stop.abort();
    }, ms);
  });
  try {
    return await Promise.race([call(stop.signal), late]);
  } finally {
    clearTimeout(timer);
  }
}
/** A phone that was off for longer than this finds the news in its bell list and is not rung for it. */
const FRESH_MS = 4 * 3_600_000;
/** The messages of a page, and the phones whose address this worker cannot open: another worker, or this one with the right
 * setting, sends to them at the next try. */
function opened(
  keys: string,
  page: Phone[],
  now: Date,
): { messages: PushMessage[]; closed: Phone[] } {
  const messages: PushMessage[] = [];
  const closed: Phone[] = [];
  for (const phone of page) {
    const address = openAddress(keys, phone);
    if (address === null) {
      closed.push(phone);
      continue;
    }
    const { id: device, tag } = phone;
    const ends_at = new Date(Math.min(phone.ends_at.getTime(), now.getTime() + FRESH_MS));
    const data = { ...phone.data, to: device, tag, until: ends_at.toISOString() };
    messages.push({ device, address, tag, data, urgent: true, ends_at });
  }
  if (closed.length > 0 && messages.length === 0) throw new Error("push: no key opens this page");
  return { messages, closed };
}

/** Sends the next page. Returns the wait in ms before another call is worth it, or null when nothing is waiting. */
export async function pushPage(pushing: Pushing, now: Date): Promise<number | null> {
  const { work, send, keys, unread, limit_ms = 10_000 } = pushing;
  const page = await work(async (c) => {
    const taken = await take(c, now, pushing);
    if (typeof taken === "object" && taken) await c.query(PACED, [now, taken.phones.length]);
    return taken;
  });
  if (typeof page !== "object" || page === null) return page;
  const { messages, closed } = opened(keys, page.phones, now);
  if (closed.length > 0) unread?.(closed.length);
  const call = () => within(limit_ms, (signal) => send(messages, signal));
  const { dead, later = [] } = messages.length === 0 ? { dead: [] } : await outbound("push", call);
  const [gone, waits] = [new Set(dead), new Set([...later, ...closed.map((phone) => phone.id)])];
  await work((c) =>
    settle(
      c,
      {
        sends: page.sends,
        took: page.phones.filter(({ id }) => !gone.has(id) && !waits.has(id)),
        dead: page.phones.filter(({ id }) => gone.has(id)),
        later: page.phones.filter(({ id }) => waits.has(id)),
      },
      now,
    ),
  );
  return 0;
}
