// VD-401, VD-423 (plan 07): the shared lists of every language. The builder reads the eligible dramas in rank order and
// stops when its lists are full, so its work follows the length of the lists and not the size of the catalogue. A list gets
// a new version only when its order changed, at most once in 10 minutes. What was taken away in between is left out by the
// read itself (feed.ts in the API), so a list never has to be hurried.
import { GENRES, LANGUAGES } from "@tribe/validators";
import type { PoolClient } from "pg";
import { type Candidate, Spread } from "./spread";
import { type Desk, inWorker } from "./tx";

const BATCH = 1_000;
/** One builder at a time; a second worker finds the lock taken and goes home. */
const LOCK = "select pg_try_advisory_xact_lock(hashtext('app.feed_lists')) as mine";

interface Row extends Candidate {
  readonly genres: readonly string[];
}
interface List {
  readonly kind: string;
  readonly genre: string;
  readonly order: Spread;
}
/** A query that opens the cursor `ranked` on the dramas of one language. */
interface Source {
  readonly sql: string;
  readonly language: string;
}
const list = (kind: string, genre = ""): List => ({ kind, genre, order: new Spread() });

const wants = ({ genre }: List, row: Row) => genre === "" || row.genres.includes(genre);

const NEWEST = "order by published_at desc, id desc";
const ranked = (which: string) => `declare ranked no scroll cursor for
  select id, channel_id, genres from app.eligible_dramas where language = $1 and ${which} ${NEWEST}`;
export const CALM = ranked("rating <> 'UA16'");
const GROWN = ranked("rating = 'UA16'");

/** Offers the dramas of one language to the lists they belong to, until every list is full or none is left. */
async function fill(client: PoolClient, lists: readonly List[], from: Source): Promise<void> {
  await client.query(from.sql, [from.language]);
  for (;;) {
    const { rows } = await client.query<Row>(`fetch ${BATCH} from ranked`);
    for (const row of rows)
      for (const { order } of lists.filter((one) => wants(one, row))) order.offer(row);
    if (rows.length < BATCH || lists.every(({ order }) => order.full())) break;
  }
  await client.query("close ranked");
}

/** $1 language, $2 now, $3 the lists. A language that never had a drama gets no rows. */
const SAVE = `insert into app.feed_lists (kind, language, genre, version, dramas, built_at)
  select new.kind, $1, new.genre, coalesce(old.version, 0) + 1, new.dramas, $2
  from json_to_recordset($3) as new (kind text, genre text, dramas uuid[])
  left join lateral (select l.version, l.dramas, l.built_at from app.feed_lists l
    where l.kind = new.kind and l.language = $1 and l.genre = new.genre order by l.version desc limit 1) old on true
  where old.version is null or (old.dramas <> new.dramas and old.built_at <= $2::timestamptz - interval '10 minutes')`;
/** The newest version stays however old it is. */
const DROP = `delete from app.feed_lists l where l.built_at <= $1::timestamptz - interval '2 hours'
  and exists (select from app.feed_lists n where (n.kind, n.language, n.genre) = (l.kind, l.language, l.genre) and n.version > l.version)`;
const KNOWN = "select exists (select from app.feed_lists where language = $1) as known";

async function buildLanguage(client: PoolClient, language: string, now: Date): Promise<number> {
  const calm = [list("fresh"), list("feed"), ...GENRES.map((genre) => list("feed", genre))];
  const grown = [list("ua16")];
  await fill(client, calm, { sql: CALM, language });
  await fill(client, grown, { sql: GROWN, language });
  const made = [...calm, ...grown].map(({ kind, genre, order }) => ({
    kind,
    genre,
    dramas: order.ids(),
  }));
  if (made.every(({ dramas }) => dramas.length === 0)) {
    const { rows } = await client.query<{ known: boolean }>(KNOWN, [language]);
    if (rows[0]?.known !== true) return 0;
  }
  const saved = await client.query(SAVE, [language, now, JSON.stringify(made)]);
  return saved.rowCount ?? 0;
}

/** Builds every list in one transaction, so no reader ever sees half of a build. Answers how many versions it wrote. */
export function buildFeed(desk: Desk, now: Date): Promise<number> {
  return inWorker(desk, async (client) => {
    const { rows } = await client.query<{ mine: boolean }>(LOCK);
    if (rows[0]?.mine !== true) return 0;
    let written = 0;
    for (const language of LANGUAGES) written += await buildLanguage(client, language, now);
    await client.query(DROP, [now]);
    return written;
  });
}
