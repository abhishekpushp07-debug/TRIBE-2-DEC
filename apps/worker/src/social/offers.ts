// VD-520: what rings now, what waits for a person's next line, and what is forgotten. Everything here runs behind the lock of
// push_control, so no two workers decide about one person at once. app.push_hours, app.push_item and the tables are in 0148.
import type { PoolClient } from "pg";

/** The rows of app.push_sends that go out now, and how many alerts were past their useful time. */
export interface Going {
  ids: string[];
  dropped: number;
}
/** Things that may ring, each for one person: episodes, or entries of his inbox. */
export interface Offers {
  people: string[];
  items: string[];
}

/** A send that nobody confirmed goes again after this, under the same tag. */
const AGAIN = "$1::timestamptz + interval '2 minutes'";
/** Things a person hears about beside his three places a day. */
const APART = "('sign_in', 'held', 'failed', 'decision', 'strike')";
const TAG = "case kind when 'episode' then 'release:' else 'notice:' end";
/** More things wait for a person; the oldest 200 are counted. */
const WAITS = `waiting = (l.waiting || excluded.waiting)[:200], since = coalesce(l.since, excluded.since),
      line_at = coalesce(l.line_at, excluded.line_at)`;

// A place is free for: a premiere he asked for, up to his three; a release, when no better one of today is left without its
// place; anything else, when every release of today has one. The best is what he watched most, then what he followed first.
// A drama that rang today waits for a line of another day.
const OFFER = `with h as materialized (
    select h.*, case when l.day = h.today then l.used else 0 end as used, coalesce(l.told, '{}') as told,
      coalesce(l.waiting, '{}') as waiting,
      array(select e.drama_id from app.episodes e where e.id = any (l.told) and l.day = h.today) as rang
    from app.push_hours($2::uuid[], $1::timestamptz) h left join app.push_people l using (account_id)),
  news as materialized (
    select n.*, t.target_id, t.own from (
      select r.episode_id, d.id as drama_id, d.channel_id, r.released_at as at
        from app.releases r join app.episodes e on e.id = r.episode_id join app.dramas d on d.id = r.drama_id
        where r.push in ('waiting', 'sending') and r.released_at > $1::timestamptz - interval '1 day'
          and e.state = 'published' and not e.held and d.state = 'published' and not d.held
      union all select e.id, d.id, d.channel_id, e.release_at from app.episodes e join app.dramas d on d.id = e.drama_id
        where e.state = 'scheduled' and not e.held and d.state = 'published' and not d.held
          and e.release_at > $1::timestamptz and e.release_at < $1::timestamptz + interval '1 day') n
    cross join lateral (values (n.drama_id, true), (n.channel_id, false)) t(target_id, own)),
  open as (
    select h.account_id, n.drama_id, min(m.created_at) as followed, (array_agg(m.alerts order by n.own desc))[1] as bell
    from h join app.marks m on m.account_id = h.account_id and m.kind = 'follow' join news n on n.target_id = m.target_id
    where (n.at at time zone h.zone)::date <= h.today and not n.episode_id = any (h.waiting) and not n.drama_id = any (h.rang)
    group by 1, 2),
  best as (
    select account_id, array_agg(drama_id order by watched desc, followed, drama_id) as dramas from (
      select *, case when count(*) over (partition by account_id) > 1
        then app.watched_lately(account_id, drama_id, $1) else 0 end as watched from open where bell <> 'none') o
    group by account_id),
  x as materialized (
    select h.*, o.item, i.kind, i.episode_id, i.drama_id, i.ends_at, coalesce(b.dramas, '{}') as best,
      i.kind = 'sign_in' or (i.kind in ${APART} and i.due_at - $1::timestamptz between interval '-2 hours' and interval '2 hours')
        is true as loud,
      row_number() over (partition by h.account_id order by i.kind in ${APART}, i.kind <> 'premiere', o.n) as nth
    from unnest($2::uuid[], $3::uuid[]) with ordinality o(account_id, item, n) join h using (account_id)
      cross join lateral app.push_item(h.account_id, o.item) i left join best b on b.account_id = h.account_id
    where i.wanted),
  y as materialized (
    select *, case when ends_at <= $1 then 'old'
      when kind in ${APART} then case when loud or not quiet then 'now' else 'later' end
      when kind = 'premiere' then case
        when direct and nth <= 3 - used and cardinality(array_positions(told, episode_id)) < 2 then 'now' else 'never' end
      when kind = 'episode' and episode_id = any (told || waiting) then 'never'
      when direct and places - used >= case kind
        when 'episode' then array_position(best, drama_id) else cardinality(best) + nth end then 'now'
      else 'line' end as way from x),
  made as (
    insert into app.push_sends (account_id, tag, items, loud, took, ends_at, again_at)
    select account_id, ${TAG} || item, array[item], loud, array(select d.id from app.devices d
        join app.inbox i on i.event_key = 'sign_in:' || d.session_id where i.id = y.item and d.account_id = y.account_id),
      ends_at, ${AGAIN} from y where way = 'now' returning id),
  noted as (
    insert into app.push_people as l (account_id, day, used, told, waiting, since, line_at)
    select account_id, max(today), count(*) filter (where way = 'now'),
      coalesce(array_agg(episode_id) filter (where way = 'now' and kind in ('episode', 'premiere')), '{}'),
      coalesce(array_agg(item order by nth) filter (where way = 'line'), '{}'),
      case when bool_or(way = 'line') then $1::timestamptz end, max(line_at) filter (where way = 'line')
    from y where kind not in ${APART} and way in ('now', 'line') group by account_id
    on conflict (account_id) do update set day = case when excluded.used > 0 then excluded.day else l.day end,
      used = case when l.day = excluded.day then l.used + excluded.used when excluded.used > 0 then excluded.used else l.used end,
      told = case when l.day = excluded.day then l.told || excluded.told when excluded.used > 0 then excluded.told else l.told end,
      ${WAITS}),
  rung as (
    update app.inbox i set ring_at = case when y.way = 'later' then y.line_at end
    from unnest($3::uuid[]) o(item) left join y using (item) where i.id = o.item)
  select array(select id from made) as ids, (select count(*) from y where way = 'old')::int as dropped`;

// A line goes at its time, outside the quiet hours and while a place is left; else it waits for the next time, as does a drama
// that rang today. What is no longer wanted at that moment is forgotten, and so is the line of someone without a signed-in phone.
const LINES = `with due as materialized (
    select * from app.push_people where line_at <= $1::timestamptz order by line_at limit $2 for update skip locked),
  h as materialized (select * from app.push_hours(array(select account_id from due), $1::timestamptz)),
  w as materialized (
    select d.account_id, w.item, w.n, i.kind, i.ends_at, i.ends_at <= $1 as old,
      case when i.kind <> 'episode' then -1 when cardinality(d.waiting) = 1 then 0
        else app.watched_lately(d.account_id, i.drama_id, $1) end as watched,
      i.kind = 'episode' and d.day = h.today
        and exists (select from app.episodes e where e.id = any (d.told) and e.drama_id = i.drama_id) is true as rang
    from due d join h using (account_id) cross join lateral unnest(d.waiting) with ordinality w(item, n)
      cross join lateral app.push_item(d.account_id, w.item) i where i.wanted),
  i as (
    select account_id, array_agg(item order by watched desc, n) filter (where not old and not rang) as items,
      array_agg(item order by n) filter (where not old and rang) as stay, max(ends_at) filter (where not rang) as ends_at,
      min(kind) filter (where not old and not rang) as kind, count(*) filter (where old) as old,
      coalesce(array_agg(item) filter (where not old and not rang and kind = 'episode'), '{}') as told
    from w group by account_id),
  x as materialized (
    select h.*, i.items, i.stay, i.ends_at, i.kind, i.old, i.told, case when d.day = h.today then d.used else 0 end as used,
      greatest(case when d.line_at = '-infinity' then app.line_after(h.chosen, h.zone, d.since) end,
        case when not h.line or (d.day = h.today and d.used = 3) then h.line_at end) as at
    from due d join h using (account_id) left join i using (account_id)),
  y as (select *, coalesce(at > $1, false) as waits, coalesce(at, $1) <= $1 and items is not null as goes from x),
  made as (
    insert into app.push_sends (account_id, tag, items, loud, ends_at, again_at)
    select account_id, case when cardinality(items) > 1 then 'line:' || gen_random_uuid() else ${TAG} || items[1] end,
      items, quiet, ends_at, ${AGAIN} from y where goes returning id),
  noted as (
    update app.push_people l set day = case when y.goes then y.today else l.day end,
      used = case when y.goes then y.used + 1 else l.used end,
      told = case when y.goes and l.day = y.today then l.told || y.told when y.goes then y.told else l.told end,
      waiting = coalesce(case when y.waits then l.waiting else y.stay end, '{}'),
      since = case when y.waits or y.stay is not null then l.since end,
      line_at = case when y.waits then y.at when y.stay is not null then y.line_at end
    from due left join y using (account_id) where l.account_id = due.account_id)
  select array(select id from made) as ids, coalesce((select sum(old) from y where not waits), 0)::int as dropped,
    (select count(*) from due)::int as due`;

// What nobody confirmed: again, or into the next line when the night has begun meanwhile.
const RETRY = `with due as materialized (
    select * from app.push_sends where again_at <= $1::timestamptz order by again_at limit $2 for update skip locked),
  x as materialized (
    select d.id, d.account_id, d.ends_at <= $1 as old, h.quiet and not d.loud as waits, h.line_at,
      array(select w.item from unnest(d.items) with ordinality w(item, n) cross join lateral app.push_item(d.account_id, w.item) i
        where i.wanted order by w.n) as items
    from due d left join app.push_hours(array(select account_id from due), $1::timestamptz) h using (account_id)),
  kept as (
    update app.push_sends s set again_at = ${AGAIN}, items = x.items from x
    where s.id = x.id and not x.old and x.waits is false and x.items <> '{}' returning s.id),
  gone as (
    delete from app.push_sends s using x where s.id = x.id and (x.old or x.waits is not false or x.items = '{}')),
  back as (
    insert into app.push_people as l (account_id, waiting, since, line_at)
    select account_id, array_agg(i), $1::timestamptz, max(line_at) from x cross join unnest(x.items) i
    where x.waits and not x.old group by account_id
    on conflict (account_id) do update set ${WAITS})
  select array(select id from kept) as ids, (select count(*) from x where old)::int as dropped,
    (select count(*) from due)::int as due`;

/** Decides about each of these things, and marks what goes out before it is sent. */
export async function offer(c: PoolClient, offers: Offers, now: Date): Promise<Going> {
  const { rows } = await c.query<Going>(OFFER, [now, offers.people, offers.items]);
  return rows[0] ?? { ids: [], dropped: 0 };
}
type Due = Going & { due: number };
const due = (sql: string) => async (c: PoolClient, now: Date, size: number) => {
  const { rows } = await c.query<Due>(sql, [now, size]);
  const [row] = rows;
  return row === undefined || row.due === 0 ? null : row;
};
/** The people whose line is due. Null: nobody. */
export const lines = due(LINES);
/** The sends that nobody confirmed in time. Null: none. */
export const retries = due(RETRY);
