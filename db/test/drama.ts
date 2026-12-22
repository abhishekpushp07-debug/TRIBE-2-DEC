// The stage every drama test plays on: one disposable database, its three logins, and accounts with a live session.
import { randomBytes, createHash, randomUUID } from "node:crypto";
import pg from "pg";
import { adminClient, cloneDb } from "../testdb.mjs";

export interface Account {
  id: string;
  token: string;
}
/** The columns the tests read; a query fills the ones it names. */
export interface Row extends pg.QueryResultRow {
  id: string;
  code: string;
  handle: string;
  state: string;
  word: string | null;
  number: number;
  revision: number;
  n: number;
  published_at: Date | null;
}
type Values = readonly unknown[];

export class Stage {
  readonly name: string;
  /** The address the API under test logs in with. */
  readonly url: string;
  readonly api: pg.Pool;
  readonly worker: pg.Pool;
  /** The cluster's administrator: seeds and reads what row security hides from every login. */
  readonly admin: pg.Client;
  private readonly drop: () => Promise<void>;

  private constructor(database: Awaited<ReturnType<typeof cloneDb>>, admin: pg.Client) {
    this.name = database.name;
    this.url = database.urls.app_user;
    this.api = new pg.Pool({ connectionString: database.urls.app_user, max: 25 });
    this.worker = new pg.Pool({ connectionString: database.urls.app_worker, max: 2 });
    this.admin = admin;
    this.drop = database.drop;
  }

  static async open(tag: string): Promise<Stage> {
    const database = await cloneDb(tag);
    return new Stage(database, await adminClient(database.name));
  }

  async close(): Promise<void> {
    await Promise.all([this.api.end(), this.worker.end(), this.admin.end()]);
    await this.drop();
  }

  async account(): Promise<Account> {
    const token = randomBytes(32).toString("base64url");
    const hash = createHash("sha256").update(token).digest();
    const made = await this.api.query<Row>(
      "select account_id as id from app.sign_in('https://issuer.test', $1, null, $2, false, 3600)",
      [randomUUID(), hash],
    );
    return { id: only(made.rows).id, token };
  }

  /** One transaction as one account, or as a guest, exactly as the API binds it. */
  as(who: Account | null, sql: string, values: Values = []): Promise<Row[]> {
    const settings = { "try.actor_id": who?.id ?? "", "try.session_epoch": who ? "1" : "" };
    return transaction(this.api, settings, [sql, values]);
  }

  asWorker(sql: string, values: Values = []): Promise<Row[]> {
    return transaction(this.worker, { "try.worker_id": "test-worker" }, [sql, values]);
  }

  async seed(sql: string, values: Values = []): Promise<Row[]> {
    return (await this.admin.query<Row>(sql, [...values])).rows;
  }

  /** Gives every episode slot of a drama a finished video. */
  async ready(drama: string): Promise<void> {
    await this.seed(
      `with m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key,
          state, sha256, duration_ms, package, digest, manifest)
        select owner_id, drama_id, id, 'episode', 1, '{x}', 'k/' || id, 'ready', repeat('a', 64), 90000,
          replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1,"card":"card.jpg"}'
        from app.episodes where drama_id = $1 and media_id is null returning id, episode_id)
      update app.episodes e set media_id = m.id from m where m.episode_id = e.id`,
      [drama],
    );
  }
}

async function transaction(
  pool: pg.Pool,
  settings: Record<string, string>,
  [sql, values]: [string, Values],
): Promise<Row[]> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    for (const [name, value] of Object.entries(settings))
      await client.query("select set_config($1, $2, true)", [name, value]);
    const { rows } = await client.query<Row>(sql, [...values]);
    await client.query("commit");
    return rows;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

/** The one element of a list that must hold exactly one. */
export function only<T>(rows: readonly T[]): T {
  const [row, ...rest] = rows;
  if (row === undefined || rest.length > 0) throw new Error(`expected 1 row, got ${rows.length}`);
  return row;
}

/** Every member a drama answer may have; a test reads the ones its route returns. */
export interface Body {
  id: string;
  code: string;
  issues: { path: string; code: string }[];
  handle: string;
  name: string;
  title: string;
  state: string;
  revision: number;
  next: string | null;
  dramas: Body[];
}
export interface Answer {
  status: number;
  headers: Headers;
  text: string;
  body: Body;
}
export interface Call {
  as?: Account | undefined;
  key?: string;
  match?: number;
  body?: object;
}
export type Caller = (route: string, call?: Call) => Promise<Answer>;

const isBody = (value: unknown): value is Body => typeof value === "object" && value !== null;

function headersOf({ as, key: once, match, body }: Call): Headers {
  const headers = new Headers();
  if (as) headers.set("authorization", `Bearer ${as.token}`);
  if (once !== undefined) headers.set("idempotency-key", once);
  if (match !== undefined) headers.set("if-match", `"${match}"`);
  if (body) headers.set("content-type", "application/json");
  return headers;
}

/** `caller(url)("POST /api/v1/…", { as, key, match, body })`: one request, its answer read to the end. */
export function caller(base: string): Caller {
  return async (route, call = {}) => {
    const [method = "GET", path = ""] = route.split(" ");
    const body = call.body ? JSON.stringify(call.body) : null;
    const response = await fetch(base + path, { method, headers: headersOf(call), body });
    const text = await response.text();
    const parsed: unknown = JSON.parse(text || "{}");
    if (!isBody(parsed)) throw new Error("not a JSON object");
    return { status: response.status, headers: response.headers, text, body: parsed };
  };
}

/** A fresh Idempotency-Key. */
export const key = (): string => `k-${randomUUID()}`;
