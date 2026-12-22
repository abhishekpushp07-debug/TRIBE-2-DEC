// What every media test needs: a creator with a drama, an uploaded file and its job, seeded past row security.
import { createHash, randomUUID } from "node:crypto";
import { inScope } from "@tribe/policy";
import type { Client, Pool, PoolClient, QueryResultRow } from "pg";

export type Kind = "episode" | "trailer" | "cover";
export interface Seeded {
  owner: string;
  drama: string;
  episode: string | null;
  asset: string;
  job: string;
  key: string;
}
interface File {
  kind?: Kind;
  bytes?: Buffer;
  /** Another file for the same creator and drama. */
  beside?: Seeded;
}
const PART = 8 * 1024 * 1024;

export async function rows<T extends QueryResultRow>(
  admin: Client,
  sql: string,
  args: unknown[] = [],
): Promise<T[]> {
  const found = await admin.query<T>(sql, args);
  return found.rows;
}

export async function one<T extends QueryResultRow>(
  admin: Client,
  sql: string,
  args: unknown[] = [],
): Promise<T> {
  const [row] = await rows<T>(admin, sql, args);
  if (!row) throw new Error("no row");
  return row;
}

/** A worker transaction as Outbox.tx makes it: the worker id is bound and remote calls are refused inside. */
export function asWorker(pool: Pool, id: string) {
  return async <T>(work: (c: PoolClient) => Promise<T>): Promise<T> => {
    const c = await pool.connect();
    try {
      await c.query("begin");
      await c.query("select set_config('try.worker_id', $1, true)", [id]);
      const result = await inScope(() => work(c));
      await c.query("commit");
      return result;
    } catch (error) {
      await c.query("rollback");
      throw error;
    } finally {
      c.release();
    }
  };
}

async function creator(admin: Client): Promise<{ owner: string; drama: string }> {
  const owner = randomUUID();
  await admin.query(
    "insert into app.accounts (id, issuer, subject) values ($1, 'https://issuer.example', $2)",
    [owner, owner],
  );
  await admin.query(
    "insert into app.session_epochs (actor_id, epoch) values ($1, 1) on conflict do nothing",
    [owner],
  );
  const drama = await one<{ id: string }>(
    admin,
    `with c as (insert into app.channels (owner_id, name) values ($1, 'Test') returning id)
     insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made)
     select id, $1, 'T', 'hi', '{family}', 'U', false from c returning id`,
    [owner],
  );
  return { owner, drama: drama.id };
}

const episodeOf = async (admin: Client, { owner, drama }: Pick<Seeded, "owner" | "drama">) =>
  (
    await one<{ id: string }>(
      admin,
      `insert into app.episodes (drama_id, owner_id, number)
       select $1, $2, coalesce(max(number), 0) + 1 from app.episodes where drama_id = $1 returning id`,
      [drama, owner],
    )
  ).id;

const checksums = (bytes: Buffer) =>
  Array.from({ length: Math.ceil(bytes.length / PART) }, (_, i) =>
    createHash("sha256")
      .update(bytes.subarray(i * PART, (i + 1) * PART))
      .digest("base64"),
  );

export async function seed(admin: Client, file: File = {}): Promise<Seeded> {
  const { kind = "episode", bytes = Buffer.from("x"), beside } = file;
  const { owner, drama } = beside ?? (await creator(admin));
  const episode =
    kind === "episode" ? (beside?.episode ?? (await episodeOf(admin, { owner, drama }))) : null;
  const key = `m/${drama}/${randomUUID()}`;
  const asset = await one<{ id: string }>(
    admin,
    `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state)
     values ($1, $2, $3, $4, $5, $6, $7, 'queued') returning id`,
    [owner, drama, episode, kind, bytes.length, checksums(bytes), key],
  );
  const job = await one<{ id: string }>(
    admin,
    "insert into app.media_jobs (asset_id, generation) values ($1, 1) returning id",
    [asset.id],
  );
  return { owner, drama, episode, asset: asset.id, job: job.id, key };
}
