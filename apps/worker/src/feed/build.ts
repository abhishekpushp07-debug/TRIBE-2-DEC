// VD-401, VD-403, VD-404, VD-423 (plan 07): the shared lists of every language. The builder reads each source in its order and
// stops when its lists are full, so its work follows the length of the lists and not the size of the catalogue. A list gets
// a new version only when its order changed, at most once in 10 minutes. What was taken away in between is left out by the
// read itself (feed.ts in the API), so a list never has to be hurried.
import { GENRES, LANGUAGES } from "@tribe/validators";
import type { PoolClient } from "pg";
import { POOLS, type Row, type Source, complete, fresh, grown, scored, trending } from "./sources";
import { PLACES, Spread } from "./spread";
import { type Desk, inWorker, indiaDay } from "./tx";

const BATCH = 1_000;
const TRENDING = 100;
/** One builder at a time; a second worker finds the lock taken and goes home. */
const LOCK = "select pg_try_advisory_xact_lock(hashtext('app.feed_lists')) as mine";

interface List {
  readonly kind: string;
  readonly genre: string;
  readonly order: Spread;
}
const list = (kind: string, genre = "", places = PLACES): List => ({
  kind,
  genre,
  order: new Spread(places),
});
/** One list of every genre, and one of each. */
const lists = (kind: string, places?: number): List[] =>
  ["", ...GENRES].map((genre) => list(kind, genre, places));
const wants = ({ genre }: List, row: Row) => genre === "" || row.genres.includes(genre);
const full = (all: readonly List[]) => all.every(({ order }) => order.full());

/** Offers what one source has to the lists it belongs to, until every list is full or nothing is left. */
async function read(client: PoolClient, { sql, values }: Source, all: readonly List[]) {
  await client.query(`declare ranked no scroll cursor for ${sql}`, [...values]);
  for (let more = !full(all); more;) {
    const { rows } = await client.query<Row>(`fetch ${BATCH} from ranked`);
    for (const row of rows)
      for (const { order } of all.filter((one) => wants(one, row))) order.offer(row);
    more = rows.length === BATCH && !full(all);
  }
  await client.query("close ranked");
}
async function fill(client: PoolClient, sources: readonly Source[], all: List[]): Promise<List[]> {
  for (const source of sources) await read(client, source, all);
  return all;
}

/** $1 language, $2 now, $3 the lists. */
const SAVE = `insert into app.feed_lists (kind, language, genre, version, dramas, built_at)
  select new.kind, $1, new.genre, coalesce(old.version, 0) + 1, new.dramas, $2
  from json_to_recordset($3) as new (kind text, genre text, dramas uuid[])
  left join lateral (select l.version, l.dramas, l.built_at from app.feed_lists l
    where l.kind = new.kind and l.language = $1 and l.genre = new.genre order by l.version desc limit 1) old on true
  where old.version is null or (old.dramas <> new.dramas and old.built_at <= $2::timestamptz - interval '10 minutes')`;
/** The newest version stays however old it is. */
const DROP = `delete from app.feed_lists l where l.built_at <= $1::timestamptz - interval '2 hours'
  and exists (select from app.feed_lists n where (n.kind, n.language, n.genre) = (l.kind, l.language, l.genre) and n.version > l.version)`;
/** The languages that have a public drama or once had one; the others cost nothing. */
const LIVE = `select l.language from unnest($1::text[]) l (language)
  where exists (select from app.dramas d where d.language = l.language and d.state = 'published' and not d.held)
    or exists (select from app.feed_lists f where f.language = l.language)`;

interface Moment {
  readonly now: Date;
  readonly today: string;
  /** The trial pool of each language. */
  readonly pools: ReadonlyMap<string, readonly string[]>;
}
async function buildLanguage(client: PoolClient, language: string, at: Moment): Promise<number> {
  const filled = [
    ...(await fill(client, fresh(language), [list("fresh")])),
    ...(await fill(client, grown(language), [list("ua16")])),
    ...(await fill(client, complete(language), [list("complete")])),
    ...(await fill(client, scored(language), lists("feed"))),
    ...(await fill(client, trending(language, at.today), lists("trending", TRENDING))),
  ].map(({ kind, genre, order }) => ({ kind, genre, dramas: order.ids() }));
  const made = [...filled, { kind: "trial", genre: "", dramas: at.pools.get(language) ?? [] }];
  const saved = await client.query(SAVE, [language, at.now, JSON.stringify(made)]);
  return saved.rowCount ?? 0;
}

/** Builds every list in one transaction, so no reader ever sees half of a build. Answers how many versions it wrote. */
export function buildFeed(desk: Desk, now: Date): Promise<number> {
  return inWorker(desk, async (client) => {
    const { rows } = await client.query<{ mine: boolean }>(LOCK);
    if (rows[0]?.mine !== true) return 0;
    const found = await client.query<{ language: string; dramas: string[] }>(POOLS, [now, PLACES]);
    const pools = new Map(found.rows.map(({ language, dramas }) => [language, dramas]));
    const at = { now, today: indiaDay(now), pools };
    const live = await client.query<{ language: string }>(LIVE, [LANGUAGES]);
    let written = 0;
    for (const { language } of live.rows) written += await buildLanguage(client, language, at);
    await client.query(DROP, [now]);
    return written;
  });
}
