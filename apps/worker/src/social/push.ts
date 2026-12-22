// VD-519 to VD-521: pushes for new episodes. One release row; this walks through its followers in pages and never writes a
// row per follower. A page is marked as owed on its phones before it is sent and settled after, so a killed worker's page is
// sent again two minutes later under the same tag. The one row of push_control keeps all workers inside one pace.
import { openAddress, outbound } from "@tribe/policy";
import type { PoolClient } from "pg";
import { allowed, service } from "../safety/consent";
import type { Work } from "./counts";
import { ringing, rung } from "./notices";
import type { Phone, PushMessage, PushSender } from "./sender";

export interface Pushing {
  work: Work;
  send: PushSender;
  keys: string;
  /** How long one call to the supplier may take: far less than the lease of its page. */
  limit_ms?: number;
  /** Hears how many phones of a page have an address this worker cannot open. */
  unread?: (phones: number) => void;
}
interface Control {
  pace: number;
  wait: number;
}
interface Release {
  episode_id: string;
  target: string;
  push_to: "drama" | "channel";
  push_after: string | null;
}
/** What one call sends, and how what was sent is marked afterwards. */
interface Page {
  phones: Phone[];
  /** About the receiver's own release: it goes out without a yes to messages. */
  own?: true;
  settle: (c: PoolClient, sent: Phone[]) => Promise<void>;
}

const CONTROL = `select pace, greatest(0, ceil(extract(epoch from free_at - $1::timestamptz) * 1000))::int as wait
  from app.push_control where not stopped for update`;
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

const LEASE = "interval '2 minutes'";
/** Marks each phone of "x" before the send: what it owes, until when, and the drama's place among the three of its day, so no
 * other page finds that place free. By night it only waits: no place is taken and nothing comes back. */
const mark = (now: string): string => {
  const today = `(${now} at time zone d.zone)::date`;
  return `marked as (update app.devices d set owed = x.owed,
      owed_at = case when cardinality(x.owed) > 0 then greatest(x.owed_at, coalesce(x.quiet, ${now} + ${LEASE})) end,
      pushed_on = case when x.rings then ${today} else d.pushed_on end,
      pushed = case when not x.rings then d.pushed when d.pushed_on = ${today} then array_remove(d.pushed, x.drama_id) || x.drama_id
        else array[x.drama_id] end
    from x where d.id = x.id returning d.id, d.key_id, d.token_sealed, x.episode_id, x.rings)
  select d.id, d.key_id, d.token_sealed as sealed, 'release:' || e.id as tag, jsonb_build_object('kind', 'episode',
    'drama_id', m.id, 'episode_id', e.id, 'title', m.title, 'number', e.number) as data
  from marked d join app.episodes e on e.id = d.episode_id join app.dramas m on m.id = e.drama_id where d.rings`;
};
const OWE = `with fit as (select d.id, d.owed, d.owed_at, q.quiet
      from app.devices d cross join lateral (select app.quiet_until(d.zone, $3) as quiet) q
      where d.account_id = any ($1::uuid[]) and not $2 = any (d.owed) and app.push_fit(d, $2, coalesce(q.quiet, $3::timestamptz))
        and app.may_use(d.account_id, 'messages')
      order by d.id for update of d),
    x as (select fit.id, fit.quiet, fit.quiet is null as rings, app.owe(fit.owed, e.id) as owed, fit.owed_at, e.id as episode_id, e.drama_id
      from fit join app.episodes e on e.id = $2),
    ${mark("$3::timestamptz")}`;
// Mornings, and pages nobody confirmed: one episode a phone, the oldest first; the next follows when the lease ends. What is no
// longer wanted is forgotten here, and of the news of a night only the newest rings.
const DUE = `with due as (select d as phone, app.quiet_until(d.zone, $1) as quiet
      from app.devices d where d.owed_at <= $1 order by d.owed_at limit $2 for update of d skip locked),
    fit as (select (due.phone).id, due.quiet, e.id as episode_id, e.drama_id, o.n, rang.yes as rang,
        row_number() over (partition by (due.phone).id, rang.yes order by o.n desc) as newest
      from due cross join unnest((due.phone).owed) with ordinality o(id, n) join app.episodes e on e.id = o.id
        join app.releases r on r.episode_id = e.id cross join lateral (select e.drama_id = any ((due.phone).pushed)
          and (due.phone).pushed_on >= (r.released_at at time zone (due.phone).zone)::date as yes) rang  -- as in push_fit
      where app.push_fit(due.phone, e.id, coalesce(due.quiet, $1::timestamptz)) and app.may_use((due.phone).account_id, 'messages')),
    kept as (select id, array_agg(episode_id order by n) as owed, array_agg(drama_id order by n) as dramas
      from fit where rang or newest = 1 or quiet is not null group by id),
    x as (select (due.phone).id, due.quiet, due.quiet is null and kept.id is not null as rings, coalesce(kept.owed, '{}') as owed,
        null::timestamptz as owed_at, kept.owed[1] as episode_id, kept.dramas[1] as drama_id
      from due left join kept on kept.id = (due.phone).id),
    ${mark("$1::timestamptz")}`;
// Confirmed. Only this page's episode goes; in the order of the ids, as OWE locks them.
const SETTLE = `with mine as (select d.id, x.episode from unnest($1::uuid[], $2::uuid[]) x(id, episode) join app.devices d on d.id = x.id
      where x.episode = any (d.owed) order by d.id for update of d)
  update app.devices d set owed = array_remove(d.owed, mine.episode),
      owed_at = case when cardinality(array_remove(d.owed, mine.episode)) > 0 then d.owed_at end
    from mine where d.id = mine.id`;
const DEAD = "delete from app.devices where id = any ($1::uuid[])";

/** The next followers of a release, marked as owed. Only the phones that may ring now come back. */
async function walk(
  c: PoolClient,
  { episode_id, target, push_to, push_after }: Release,
  { size, now }: { size: number; now: Date },
): Promise<Phone[]> {
  const begun = await c.query<{ push: string }>(BEGIN, [episode_id, now]);
  if (begun.rows[0]?.push === "skipped") return [];
  const page = await c.query<{ account_id: string }>(FOLLOWERS, [target, push_after, size]);
  const people = page.rows.map((row) => row.account_id);
  const last = people.length === size ? people.at(-1) : null;
  const ended = last === null || last === undefined;
  const next = ended ? "channel" : push_to;
  const done = ended && push_to === "channel";
  await c.query(ADVANCE, [episode_id, done ? "done" : "sending", next, last, now]);
  const phones = await c.query<Phone>(OWE, [people, episode_id, now]);
  return phones.rows;
}

/** One page of whatever is due, inside the pace. Null when nothing waits; a number is the wait in ms. */
async function take(c: PoolClient, now: Date): Promise<Page | number | null> {
  const control = await c.query<Control>(CONTROL, [now]);
  const [rule] = control.rows;
  if (rule === undefined) return null;
  if (rule.wait > 0) return rule.wait;
  const size = Math.floor(rule.pace / 10);
  const notices = await ringing(c, now);
  if (notices.ids.length > 0)
    return { phones: notices.phones, own: true, settle: (d) => rung(d, notices.ids) };
  const due = await c.query<Phone>(DUE, [now, size]);
  if (due.rows.length > 0) return { phones: due.rows, settle: pushed };
  const { rows } = await c.query<Release>(NEXT, [now]);
  const [release] = rows;
  return release ? { phones: await walk(c, release, { size, now }), settle: pushed } : null;
}
async function pushed(c: PoolClient, sent: Phone[]): Promise<void> {
  const episodes = sent.map(({ data }) => ("episode_id" in data ? data.episode_id : null));
  await c.query(SETTLE, [sent.map((phone) => phone.id), episodes]);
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
/** The messages of a page whose addresses this worker can open. A phone sealed with another key stays as it is, still owed:
 * another worker, or this one with the right setting, sends to it. */
function opened(
  { keys, unread }: Pushing,
  phones: Phone[],
): { sent: Phone[]; messages: PushMessage[] } {
  const sent: Phone[] = [];
  const messages: PushMessage[] = [];
  for (const phone of phones) {
    const address = openAddress(keys, phone);
    if (address === null) continue;
    sent.push(phone);
    messages.push({ device: phone.id, address, tag: phone.tag, data: phone.data });
  }
  if (phones.length > sent.length) unread?.(phones.length - sent.length);
  if (phones.length > 0 && sent.length === 0) throw new Error("push: no key opens this page");
  return { sent, messages };
}

/** Sends the next page. Returns the wait in ms before another call is worth it, or null when nothing is waiting. */
export async function pushPage(pushing: Pushing, now: Date): Promise<number | null> {
  const { work, send, limit_ms = 10_000 } = pushing;
  const page = await work(async (c) => {
    const taken = await take(c, now);
    if (typeof taken === "object" && taken) await c.query(PACED, [now, taken.phones.length]);
    return taken;
  });
  if (typeof page !== "object" || page === null) return page;
  const { sent, messages } = opened(pushing, page.phones);
  // Asked again at the last moment; whoever said no since the page was taken is settled like the others and hears nothing.
  const fit = page.own ? service(messages) : await work((c) => allowed(c, "messages", messages));
  const call = () => within(limit_ms, (signal) => send(fit, signal));
  const { dead } = fit.length === 0 ? { dead: [] } : await outbound("push", call);
  await work(async (c) => {
    await page.settle(c, sent);
    await c.query(DEAD, [dead]);
  });
  return 0;
}
