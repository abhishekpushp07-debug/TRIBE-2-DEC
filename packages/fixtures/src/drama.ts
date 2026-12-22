// Drama fixtures (VD): an account with a live session, and a drama whose episodes have ready files. Test data only.
import { createHash, randomBytes, randomUUID } from "node:crypto";

interface Database {
  query(sql: string, values?: unknown[]): Promise<{ rows: Record<string, string>[] }>;
}
export interface SeededAccount {
  id: string;
  token: string;
}
export interface SeededEpisode {
  id: string;
  number: number;
  package: string;
}
export interface SeededDrama {
  id: string;
  episodes: SeededEpisode[];
}

/** `api` is the API's own login. */
export async function seedAccount(api: Database): Promise<SeededAccount> {
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest();
  const { rows } = await api.query(
    "select account_id from app.sign_in('https://issuer.test', $1, null, $2, false, 3600)",
    [randomUUID(), hash],
  );
  return { id: rows[0]?.account_id ?? "", token };
}

const episodeOf = (row: Record<string, string>): SeededEpisode => ({
  id: row.id ?? "",
  number: Number(row.number),
  package: row.package ?? "",
});
/** What the media line writes for 90 seconds in one quality, and the name of a card's picture that some tests ask for. */
const MANIFEST = JSON.stringify({
  v: 1,
  card: "card.jpg",
  posters: ["card.jpg"],
  silent: false,
  captions: [],
  renditions: [{ w: 360, h: 640, kbps: 500, bytes: 5_625_000, codecs: "avc1.64001e,mp4a.40.2" }],
});
/** `admin` passes row security (testdb's adminClient). Episodes 1 to `released` are out; `drafts` more have a file and wait. */
export async function seedDrama(
  admin: Database,
  owner: string,
  { released = 6, drafts = 0, state = "published", rating = "U", durationMs = 90_000 } = {},
): Promise<SeededDrama> {
  await admin.query(
    "insert into app.channels (owner_id, name) values ($1, 'Test') on conflict do nothing",
    [owner],
  );
  const drama = await admin.query(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, descriptors, ai_made, state, published_at)
    select id, $1, 'Test drama', 'hi', '{family}', $2, case when $2 = 'U' then '{}' else '{violence}' end::text[], false, $3, now() from app.channels where owner_id = $1 returning id`,
    [owner, rating, state],
  );
  const id = String(drama.rows[0]?.id);
  const { rows } = await admin.query(
    `with e as (insert into app.episodes (drama_id, owner_id, number, title) select $1, $2, n, 'Episode ' || n from generate_series(1, $3::int) n returning id, number),
      m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest, duration_ms)
        select $2, $1, e.id, 'episode', 1, '{x}', 'm/' || e.id, 'ready', repeat('a', 64), replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), $5, $4 from e returning id, episode_id, package)
    select e.id, e.number, m.id as media, m.package from e join m on m.episode_id = e.id order by e.number`,
    [id, owner, released + drafts, durationMs, MANIFEST],
  );
  await admin.query(
    "update app.episodes e set media_id = m.id from app.media_assets m where m.episode_id = e.id and e.drama_id = $1",
    [id],
  );
  // The free ones first: no later episode is released before them (0017).
  const release =
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number between $2::int and $3::int";
  await admin.query(release, [id, 1, Math.min(5, released)]);
  await admin.query(release, [id, 6, released]);
  return { id, episodes: rows.map(episodeOf) };
}
