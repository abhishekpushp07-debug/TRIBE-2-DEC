// VD-405, VD-407 (plan 07): what the order of one viewer reads: his taste in one query, and the shared lists of a language,
// kept in this process for a few seconds because they are the same for everyone.
import { systemClock } from "@tribe/policy";
import { db } from "../../db";
import type { Session } from "../../session";
import type { Card, Deck, Taste } from "./decks";
import { asMember } from "./member";
import { keyRules } from "./search-key";

/** Half after two weeks. */
const WEIGHT = "0.5 ^ (greatest(0, extract(epoch from now() - a.at)::float) / 1209600)";
/**
 * $1 is the account. Choices and hides always count. What he watched, liked, followed or searched counts only after his yes
 * (ruling 25), and an act weighs half after two weeks. A hidden drama steers nothing and is never named. The cost is bounded:
 * the 700 newest places, four weeks of 25 episodes a day, tell what was seen, for the phone remembers older ones itself
 * (VD-406.01), and points and new episodes are looked for in the 100 dramas watched last. Many ids travel as one string, 36
 * letters each: an array of them takes longer to write and to read.
 */
export const TASTE = `
with allowed as materialized (select app.history_allowed() as yes),
  hid as materialized (select target_id, kind, reason, created_at from app.hides where account_id = $1),
  newest as materialized (
    select episode_id, finished, seq from app.viewer_places where viewer_id = $1 and (select yes from allowed) order by day desc, seq desc limit 700),
  marked as materialized (
    select kind, target_id, created_at as at from app.marks where account_id = $1 and kind in ('like', 'follow') and (select yes from allowed)),
  latest as materialized (select * from marked order by at desc limit 100),
  typed as materialized (
    select word, drama_id, at from app.searches where account_id = $1 and word is not null and (select yes from allowed) order by at desc limit 20),
  episodes as materialized (
    select * from app.dramas_of(array(select episode_id from newest union all select target_id from latest where kind = 'like'))),
  places as materialized (
    select e.drama_id, max(w.seq) as seq, count(*) filter (where w.finished) as finished, max(e.number) filter (where w.finished) as done
    from newest w join episodes e on e.id = w.episode_id group by 1),
  done as materialized (select drama_id, seq, finished, done + 1 as next from places where done is not null order by seq desc limit 100),
  back as materialized (
    select d.drama_id, d.seq from done d join app.next_out(array(select drama_id from done), array(select next from done)) n using (drama_id)
    where n.published_at > to_timestamp(d.seq / 1000.0)),
  acts as materialized (
    select drama_id, least(finished, 3)::float as points, to_timestamp(seq / 1000.0) as at, true as seen from done
    union all
    select coalesce(e.drama_id, l.target_id), case l.kind when 'follow' then 3 else 2 end, l.at, false from latest l left join episodes e on e.id = l.target_id
    union all
    select drama_id, 1, at, false from typed where drama_id is not null),
  less as materialized (select target_id from hid where kind = 'drama' and reason is distinct from 'seen' order by created_at desc limit 50),
  facts as materialized (select * from app.kinds_of(array(select drama_id from acts union all select target_id from less))),
  recent as materialized (
    select a.at, a.seen, d.title, d.genres, a.points * ${WEIGHT} as weight
    from acts a join facts d on d.id = a.drama_id where a.drama_id not in (select target_id from hid) and d.channel_id not in (select target_id from hid))
select coalesce(c.languages, '{}') as languages, coalesce(c.genres, '{}') as genres,
  (select string_agg(target_id::text, '') from hid) as hidden,
  (select coalesce(jsonb_object_agg(kind, n), '{}') from (
    select d.language || ' ' || genre as kind, count(*) as n from less h join facts d on d.id = h.target_id, unnest(d.genres) genre group by 1) k) as lowered,
  (select string_agg(drama_id::text, '' order by seq) from places where drama_id not in (select drama_id from back)) as seen,
  array(select drama_id from back order by seq desc) as returned,
  (select coalesce(jsonb_object_agg(genre, weight), '{}') from (
    select genre, sum(weight) as weight from recent, unnest(genres) genre group by 1) g) as liked,
  (select coalesce(jsonb_object_agg(genre, title), '{}') from (
    select distinct on (genre) genre, title from recent, unnest(genres) genre where seen order by genre, at desc) g) as because,
  (select string_agg(target_id::text, '') from (select target_id from marked where kind = 'follow' order by at desc limit 500) f) as followed,
  (select coalesce(jsonb_agg(jsonb_build_object('word', word, 'weight', ${WEIGHT})), '[]') from typed a where drama_id is null) as typed
from (select 1) one left join app.choices c on c.account_id = $1`;

/** Every viewer is read by the same keys, and planning takes over a tenth of the time: each connection plans it once. */
export const ONE_PLAN =
  "select set_config('plan_cache_mode', 'force_generic_plan', true), set_config('jit', 'off', true)";

interface Row {
  languages: string[];
  genres: string[];
  hidden: string | null;
  lowered: Record<string, number>;
  seen: string | null;
  returned: string[];
  liked: Record<string, number>;
  because: Record<string, string>;
  followed: string | null;
  typed: { word: string; weight: number }[];
}
const idsOf = (joined: string | null): string[] => joined?.match(/.{36}/gu) ?? [];
/** What was done with dramas, and what was typed when it names a genre. */
async function likedOf({ liked, typed }: Row): Promise<Map<string, number>> {
  const all = new Map(Object.entries(liked));
  if (typed.length === 0) return all;
  const [rule] = await keyRules();
  for (const { word, weight } of typed) {
    const genre = rule?.genre(word);
    if (genre !== undefined) all.set(genre, (all.get(genre) ?? 0) + weight);
  }
  return all;
}
/** The taste, and for each genre the drama that brought it in. */
export type Known = Taste & { readonly because: ReadonlyMap<string, string> };
/** `limit`: in milliseconds. */
export async function readTaste(me: Session, limit: number): Promise<Known> {
  const { rows } = await asMember(
    me,
    async (c) => {
      await c.query(ONE_PLAN);
      return c.query<Row>({ name: "taste", text: TASTE, values: [me.accountId] });
    },
    limit,
  );
  const [row] = rows;
  if (!row) throw new Error("no taste");
  return {
    ...row,
    hidden: new Set(idsOf(row.hidden)),
    lowered: new Map(Object.entries(row.lowered)),
    seen: idsOf(row.seen),
    liked: await likedOf(row),
    because: new Map(Object.entries(row.because)),
    followed: new Set(idsOf(row.followed)),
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
