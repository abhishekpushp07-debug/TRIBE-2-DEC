// VD-405, VD-407 (plan 07): what the order of one viewer reads: his taste in one query, and the shared lists of a language,
// kept in this process for a few seconds because they are the same for everyone.
import { systemClock } from "@tribe/policy";
import { db } from "../../db";
import type { Session } from "../../session";
import type { Card, Deck, Taste } from "./decks";
import { asMember } from "./member";
import { keyRules } from "./search-key";

/**
 * $1 is the account. Choices and hides always count. What he watched, liked, followed or searched counts only after his yes
 * (ruling 25), and an act weighs half after two weeks. A hidden drama steers nothing and is never named, nor is one of a channel
 * whose owner and he are apart by a block. The cost is bounded:
 * the 2,000 newest places tell what was seen, for the phone remembers older ones itself (VD-406.01), a new episode is
 * looked for in the 200 dramas watched last, and of his searches those count that stand in his own list (VD-418.02).
 */
export const TASTE = `
with allowed as materialized (select app.history_allowed() as yes),
  hid as materialized (
    select target_id, kind, reason, created_at from app.hides where account_id = $1 union all select id, 'channel', null, null from app.apart() id),
  places as materialized (
    select e.drama_id, max(w.seq) as seq, count(*) filter (where w.finished) as finished, max(e.number) filter (where w.finished) as done
    from (select episode_id, finished, seq from app.viewer_places where viewer_id = $1 and (select yes from allowed) order by seq desc limit 2000) w
    join app.episodes e on e.id = w.episode_id group by 1),
  back as materialized (
    select p.drama_id, p.seq from (select * from places where done is not null order by seq desc limit 200) p
    join app.episodes n on n.drama_id = p.drama_id and n.number = p.done + 1 and n.state = 'published' and not n.held
      and n.published_at > to_timestamp(p.seq / 1000.0)),
  signals as materialized (
    select kind, drama_id, channel_id, made_at from app.taste_signals where account_id = $1 and (select yes from allowed)
    order by made_at desc limit 500),
  acts as (
    select drama_id, least(finished, 3)::float as points, to_timestamp(seq / 1000.0) as at, true as seen from places where finished > 0
    union all
    select drama_id, case kind when 'follow' then 3 when 'like' then 2 else 1 end, made_at, false from signals where drama_id is not null),
  recent as materialized (
    select a.at, a.seen, d.title, d.genres, a.points * 0.5 ^ (greatest(0, extract(epoch from now() - a.at)::float) / 1209600) as weight
    from (select * from acts order by at desc limit 200) a join app.dramas d on d.id = a.drama_id and d.state = 'published' and not d.held
    where a.drama_id not in (select target_id from hid) and d.channel_id not in (select target_id from hid))
select coalesce(c.languages, '{}') as languages, coalesce(c.genres, '{}') as genres,
  array(select target_id from hid) as hidden,
  (select coalesce(jsonb_object_agg(kind, n), '{}') from (
    select d.language || ' ' || genre as kind, count(*) as n
    from (select target_id from hid where kind = 'drama' and reason is distinct from 'seen' order by created_at desc limit 100) h
    join app.dramas d on d.id = h.target_id, unnest(d.genres) genre group by 1) k) as lowered,
  array(select drama_id from places where drama_id not in (select drama_id from back) order by seq) as seen,
  array(select drama_id from back order by seq desc) as returned,
  (select coalesce(jsonb_object_agg(genre, weight), '{}') from (
    select genre, sum(weight) as weight from recent, unnest(genres) genre group by 1) g) as liked,
  (select coalesce(jsonb_object_agg(genre, title), '{}') from (
    select distinct on (genre) genre, title from recent, unnest(genres) genre where seen order by genre, at desc) g) as because,
  array(select distinct channel_id from signals where kind = 'follow' and channel_id is not null) as followed,
  (select coalesce(jsonb_agg(jsonb_build_object('word', word, 'weight', 0.5 ^ (extract(epoch from now() - at)::float / 1209600))), '[]') from (
    select word, at from app.searches where account_id = $1 and word is not null and (select yes from allowed) order by at desc, word limit 20) s) as searched
from (select 1) one left join app.choices c on c.account_id = $1`;

interface Row {
  languages: string[];
  genres: string[];
  hidden: string[];
  lowered: Record<string, number>;
  seen: string[];
  returned: string[];
  liked: Record<string, number>;
  because: Record<string, string>;
  followed: string[];
  searched: { word: string; weight: number }[];
}
/** What he watched and liked, and one point for each genre that a search of his names (VD-418.10). */
async function likedBy({ liked, searched }: Row): Promise<ReadonlyMap<string, number>> {
  const points = new Map(Object.entries(liked));
  if (searched.length === 0) return points;
  const [rule] = await keyRules();
  for (const { word, weight } of searched)
    for (const genre of rule?.genres(word) ?? [])
      points.set(genre, (points.get(genre) ?? 0) + weight);
  return points;
}
/** The taste, and for each genre the drama that brought it in. */
export type Known = Taste & { readonly because: ReadonlyMap<string, string> };
/** `limit`: in milliseconds. */
export async function readTaste(me: Session, limit: number): Promise<Known> {
  const { rows } = await asMember(me, (c) => c.query<Row>(TASTE, [me.accountId]), limit);
  const [row] = rows;
  if (!row) throw new Error("no taste");
  return {
    ...row,
    hidden: new Set(row.hidden),
    lowered: new Map(Object.entries(row.lowered)),
    liked: await likedBy(row),
    because: new Map(Object.entries(row.because)),
    followed: new Set(row.followed),
  };
}

/** The first 400 places of each feed list of language $1, and their dramas that may be shown now. */
const DECK = `
with lists as materialized (
  select genre, version, dramas[1:400] as dramas from app.newest_lists where kind = 'feed' and language = $1 order by genre)
select (select coalesce(json_agg(l), '[]') from lists l) as lists,
  (select coalesce(json_agg(json_build_object('id', e.id, 'channel', e.channel_id, 'genres', e.genres)), '[]') from app.eligible_dramas e
    where e.id in (select unnest(dramas) from lists) and e.rating <> 'UA16') as cards`;
interface Lists {
  lists: { genre: string; version: number; dramas: string[] }[];
  cards: Card[];
}
async function load(language: string): Promise<Deck> {
  const { rows } = await db().query<Lists>(DECK, [language]);
  const { lists, cards } = rows[0] ?? { lists: [], cards: [] };
  const shown = new Map(cards.map((card) => [card.id, card]));
  return {
    language,
    lists: lists.map(({ genre, version, dramas }) => ({
      genre,
      version,
      cards: dramas.map((id) => shown.get(id) ?? null),
    })),
  };
}

const FRESH_MS = 10_000;
const RETRY_MS = 1_000;
/** The shared lists by language. Old ones serve while new ones are read, so no viewer waits for a refill but the first. */
export class Shared {
  private readonly kept = new Map<string, { deck: Promise<Deck>; until: number }>();

  async get(language: string): Promise<Deck> {
    const now = systemClock.now().getTime();
    const held = this.kept.get(language);
    if (held && now < held.until) return held.deck;
    const until = now + FRESH_MS;
    const next = load(language);
    if (!held) {
      this.kept.set(language, { deck: next, until });
      next.catch(() => this.kept.delete(language));
      return next;
    }
    held.until = until;
    next
      .then(() => this.kept.set(language, { deck: next, until }))
      .catch(() => {
        held.until = now + RETRY_MS;
      });
    return held.deck;
  }
}
