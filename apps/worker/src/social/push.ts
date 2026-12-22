// VD-519 to VD-521: pushes for new episodes. One release row; this walks through its followers in pages and never writes a
// row per follower. A page is marked as owed on its phones before it is sent and settled after, so a killed worker's page is
// sent again two minutes later under the same tag. The one row of push_control keeps all workers inside one pace.
import { openAddress, outbound } from "@tribe/policy";
import type { PoolClient } from "pg";
import type { Work } from "./counts";
import { ringing, rung } from "./notices";
import type { Phone, PushSender } from "./sender";

export interface Pushing {
  work: Work;
  send: PushSender;
  keys: string;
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
/** What one call sends, and how it is marked as sent afterwards. */
interface Page {
  phones: Phone[];
  settle: (c: PoolClient) => Promise<void>;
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
// Episodes out on the same day in India are one push: the first release walks, the others are skipped.
const BEGIN = `update app.releases r set push_day = coalesce(r.push_day, x.today), push = case when r.push = 'waiting' and exists (
    select from app.releases o where o.drama_id = r.drama_id and o.episode_id <> r.episode_id and o.push in ('sending', 'done') and o.push_day = x.today)
    then 'skipped' else 'sending' end
  from (select ($2::timestamptz at time zone 'Asia/Kolkata')::date as today) x where r.episode_id = $1 returning r.push`;
export const FOLLOWERS = `select account_id from app.marks
  where target_id = $1 and metric = 'follows' and ($2::uuid is null or account_id > $2) order by account_id limit $3`;
const ADVANCE = `update app.releases set push = $2, push_to = $3, push_after = $4, paged_at = $5 where episode_id = $1`;

const LEASE = "interval '2 minutes'";
const FACE = `d.id, d.key_id, d.token_sealed as sealed, 'release:' || e.id as tag, jsonb_build_object('kind', 'episode',
    'drama_id', m.id, 'episode_id', e.id, 'title', m.title, 'number', e.number) as data`;
const OWE = `with fit as (select d.id, app.quiet_until(d.zone, $3) as quiet from app.devices d
      where d.account_id = any ($1::uuid[]) and app.push_fit(d, $2, $3::timestamptz) order by d.id for update of d),
    owed as (update app.devices d set owed_episode = $2, owed_at = coalesce(fit.quiet, $3::timestamptz + ${LEASE})
      from fit where d.id = fit.id returning d.*, fit.quiet)
  select ${FACE} from owed d join app.episodes e on e.id = $2 join app.dramas m on m.id = e.drama_id where d.quiet is null`;
// Mornings, and pages nobody confirmed. What is no longer wanted is forgotten here.
const DUE = `with due as (select d.id, app.push_fit(d, d.owed_episode, $1::timestamptz) as fit, app.quiet_until(d.zone, $1) as quiet
      from app.devices d where owed_at <= $1 order by owed_at limit $2 for update of d skip locked),
    owed as (update app.devices d set owed_episode = case when due.fit then d.owed_episode end,
        owed_at = case when due.fit then coalesce(due.quiet, $1::timestamptz + ${LEASE}) end
      from due where d.id = due.id returning d.*, due.fit and due.quiet is null as now)
  select ${FACE} from owed d join app.episodes e on e.id = d.owed_episode join app.dramas m on m.id = e.drama_id where d.now`;
const TODAY = "($2::timestamptz at time zone d.zone)::date";
const SETTLE = `update app.devices d set owed_at = null, owed_episode = null, pushed_on = ${TODAY},
    pushed = case when d.pushed_on = ${TODAY} then (d.pushed || e.drama_id)[1:3] else array[e.drama_id] end
  from app.episodes e where d.id = any ($1::uuid[]) and e.id = d.owed_episode`;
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
    return { phones: notices.phones, settle: (d) => rung(d, notices.ids) };
  const due = await c.query<Phone>(DUE, [now, size]);
  if (due.rows.length > 0) return pushed(due.rows, now);
  const { rows } = await c.query<Release>(NEXT, [now]);
  const [release] = rows;
  return release ? pushed(await walk(c, release, { size, now }), now) : null;
}
const pushed = (phones: Phone[], now: Date): Page => ({
  phones,
  settle: async (c) => {
    await c.query(SETTLE, [phones.map((phone) => phone.id), now]);
  },
});

/** Sends the next page. Returns the wait in ms before another call is worth it, or null when nothing is waiting. */
export async function pushPage({ work, send, keys }: Pushing, now: Date): Promise<number | null> {
  const page = await work(async (c) => {
    const taken = await take(c, now);
    if (typeof taken === "object" && taken) await c.query(PACED, [now, taken.phones.length]);
    return taken;
  });
  if (typeof page !== "object" || page === null) return page;
  const messages = page.phones.flatMap(({ id, tag, data, ...sealed }) => {
    const address = openAddress(keys, sealed);
    return address === null ? [] : [{ device: id, address, tag, data }];
  });
  const answer = messages.length === 0 ? null : await outbound("push", () => send(messages));
  const unread = page.phones.filter((phone) => !messages.some((sent) => sent.device === phone.id));
  await work(async (c) => {
    await c.query(DEAD, [[...(answer?.dead ?? []), ...unread.map((phone) => phone.id)]]);
    await page.settle(c);
  });
  return 0;
}
