// One disposable database, one running API and one worker connection for the social lane's tests (VD-508 to VD-524).
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { type Api, startApi } from "../../apps/api/dist/test/harness.js";
import { adminClient, cloneDb, ensureTemplate } from "../testdb.mjs";

export type Json = string | number | boolean | null | Json[] | { [key in string]: Json };
export interface Answer {
  status: number;
  headers: Headers;
  text: string;
  body: Json;
}
export interface Person {
  id: string;
  session: string;
  token: string;
}
/** Someone with a public name: the small channel row a commenter picks once. */
export interface Named extends Person {
  channel: string;
  handle: string;
}
export interface Drama {
  id: string;
  channel: string;
  episodes: string[];
}

interface Logins {
  app_user: string;
  app_worker: string;
}

const isJson = (value: unknown): value is Json => value !== undefined;

/** One value inside an answer, by its path. */
export function at(body: Json, ...path: (string | number)[]): Json {
  let value: Json | undefined = body;
  for (const key of path) {
    if (typeof value !== "object" || value === null) return null;
    value = Array.isArray(value) ? value[Number(key)] : value[key];
  }
  return value ?? null;
}
/** The same, when the test needs it as text. */
export function word(body: Json, ...path: (string | number)[]): string {
  const value = at(body, ...path);
  assert.ok(typeof value === "string", `${path.join(".")} is text`);
  return value;
}
export function items(body: Json): Json[] {
  const list = at(body, "items");
  assert.ok(Array.isArray(list), "the answer holds items");
  return list;
}

/** The key of the page after this one; empty on the last. */
export function more(body: Json): string {
  const next = at(body, "next");
  return typeof next === "string" ? next : "";
}

async function inTransaction<T>(
  pool: pg.Pool,
  bind: [string, string[]] | null,
  fn: (c: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    if (bind) await c.query(...bind);
    const value = await fn(c);
    await c.query("commit");
    return value;
  } catch (error) {
    await c.query("rollback");
    throw error;
  } finally {
    c.release();
  }
}

export class World {
  readonly api: Api;
  /** The database, for a test that opens its own connection. */
  get name(): string {
    return this.admin.database ?? "";
  }
  readonly admin: pg.Client;
  readonly #user: pg.Pool;
  readonly #worker: pg.Pool;
  readonly #drop: () => Promise<void>;
  readonly #env: Record<string, string>;
  /** The logins of the two programs, for a test that runs a part of them itself. */
  readonly urls: Logins;

  private constructor(
    api: Api,
    admin: pg.Client,
    rest: [pg.Pool, pg.Pool, () => Promise<void>, Record<string, string>, Logins],
  ) {
    this.api = api;
    this.admin = admin;
    [this.#user, this.#worker, this.#drop, this.#env, this.urls] = rest;
  }

  /** Fails with an assertion while the step's migration is missing. */
  static async open(tag: string, table: string, env: Record<string, string> = {}): Promise<World> {
    await ensureTemplate();
    const database = await cloneDb(tag);
    const { app_user, app_worker } = database.urls;
    const limits = { RATE_LIMIT_PER_MIN: "100000", RATE_LIMIT_IP_PER_MIN: "100000" };
    const settings = { DATABASE_URL: app_user, ...limits, ...env };
    const api = await startApi(settings);
    const worker = new pg.Pool({ connectionString: app_worker, max: 3 });
    // A test may kill any worker connection; its query then fails by itself.
    worker.on("error", () => null);
    worker.on("connect", (c) => c.on("error", () => null));
    const world = new World(api, await adminClient(database.name), [
      new pg.Pool({ connectionString: app_user, max: 4 }),
      worker,
      database.drop,
      settings,
      database.urls,
    ]);
    if ((await world.count("select count(to_regclass($1)) n", [table])) === 1) return world;
    await world.close();
    return assert.fail(`${table} exists`);
  }

  async close(): Promise<void> {
    await this.api.stop();
    await Promise.all([this.#user.end(), this.#worker.end(), this.admin.end()]);
    await this.#drop();
  }

  async person(): Promise<Person> {
    const token = randomBytes(32).toString("base64url");
    const made = await this.#user.query<{ account_id: string; session_id: string }>(
      "select account_id, session_id from app.sign_in('https://issuer.test', $1, null, $2, false, 3600)",
      [randomUUID(), createHash("sha256").update(token).digest()],
    );
    const [row] = made.rows;
    assert.ok(row);
    return { id: row.account_id, session: row.session_id, token };
  }

  async named(): Promise<Named> {
    const who = await this.person();
    // Letters only: ten digits in a row would be a phone number to the filter.
    const letters = Array.from(randomBytes(12), (byte) => String.fromCodePoint(97 + (byte % 26)));
    const handle = `v_${letters.join("")}`;
    const made = await this.as(
      who,
      "insert into app.channels (owner_id, name) values ($1, $2) returning id",
      [who.id, `Viewer ${handle}`],
    );
    const channel = word(made, 0, "id");
    await this.as(who, "insert into app.handles (handle, channel_id) values ($1, $2)", [
      handle,
      channel,
    ]);
    return { ...who, handle, channel };
  }

  /** A second API process on the same database. */
  twin(env: Record<string, string> = {}): Promise<Api> {
    return startApi({ ...this.#env, ...env });
  }

  /** A published drama with released episodes; the owner's channel is made once. */
  async drama(owner: Person, episodes = 6): Promise<Drama> {
    const made = await this.admin.query<{ id: string; drama_id: string; channel_id: string }>(
      `with ch as (insert into app.channels (owner_id, name) values ($1, 'Test channel')
           on conflict (owner_id) do update set name = excluded.name returning id),
         d as (insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
           select id, $1, 'Secret title', 'hi', '{family}', 'U', false, 'published', now() from ch returning id, channel_id),
         e as (insert into app.episodes (drama_id, owner_id, number, state, published_at)
           select d.id, $1, n, 'published', now() from d, generate_series(1, $2::int) n returning id, number)
       select e.id, d.id as drama_id, d.channel_id from d left join e on true order by e.number`,
      [owner.id, episodes],
    );
    const [first] = made.rows;
    assert.ok(first);
    const ids = made.rows.map((row) => row.id);
    return { id: first.drama_id, channel: first.channel_id, episodes: episodes === 0 ? [] : ids };
  }

  /** `route` is "GET /path", or "GET http://…" for a second process, and a third word is the revision for If-Match; the session goes in the header, the body as JSON. */
  async call(route: string, who?: Person | null, body?: unknown): Promise<Answer> {
    const [method = "GET", path = "/", revision] = route.split(" ");
    const url = new URL(path, this.api.url);
    const headers = {
      ...(revision === undefined ? {} : { "if-match": `"${revision}"` }),
      ...(who ? { authorization: `Bearer ${who.token}` } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    };
    const sent = body === undefined ? {} : { body: JSON.stringify(body) };
    const response = await fetch(url, { method, headers, ...sent });
    const text = await response.text();
    const parsed: unknown = text === "" ? null : JSON.parse(text);
    assert.ok(isJson(parsed));
    return { status: response.status, headers: response.headers, text, body: parsed };
  }

  /** Posts one comment under a fresh id. */
  comment(who: Person, episode: string, text: string): Promise<Answer> {
    return this.call(`POST /api/v1/episodes/${episode}/comments`, who, { id: randomUUID(), text });
  }

  /** The same, when only the comment's id matters. */
  async said(who: Person, episode: string, text: string): Promise<string> {
    return word((await this.comment(who, episode, text)).body, "id");
  }
  edit(who: Person, comment: string, text: string): Promise<Answer> {
    return this.call(`PATCH /api/v1/me/comments/${comment}`, who, { text });
  }

  /** What everyone reads under an episode, newest first, as text. */
  async newest(episode: string): Promise<string> {
    return (await this.call(`GET /api/v1/public/episodes/${episode}/comments?order=newest`)).text;
  }

  /** One statement as one account, exactly as the API binds it. */
  as(who: Person, sql: string, values: unknown[] = []): Promise<Json[]> {
    const bind = `select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)`;
    return inTransaction(this.#user, [bind, [who.id]], async (c) => {
      const result = await c.query<Record<string, Json>>(sql, values);
      return result.rows;
    });
  }

  /** One worker transaction, as the outbox engine binds it. */
  readonly work = <T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> =>
    inTransaction(
      this.#worker,
      [
        "select set_config('try.worker_id', $1, true), set_config('try.job_kind', $1, true)",
        ["social"],
      ],
      fn,
    );

  /** One number, read past row security. */
  async count(sql: string, values: unknown[] = []): Promise<number> {
    const result = await this.admin.query<{ n: string | null }>(sql, values);
    return Number(result.rows[0]?.n ?? 0);
  }
}

/** A world with a named creator and one released episode. */
export async function stage(
  tag: string,
  table: string,
): Promise<{ w: World; creator: Named; drama: Drama; ep: string }> {
  const w = await World.open(tag, table);
  const creator = await w.named();
  const drama = await w.drama(creator, 1);
  return { w, creator, drama, ep: drama.episodes[0] ?? "" };
}
