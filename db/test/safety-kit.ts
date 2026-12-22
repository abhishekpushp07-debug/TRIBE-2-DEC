// Seeds and logins shared by the safety lane's tests. Seeds go in as the cluster's administrator; every checked statement
// runs as the API's or the worker's own login, bound exactly as the programs bind it.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { adminClient, cloneDb, ensureTemplate } from "../testdb.mjs";

export type Row = Record<string, unknown>;
export interface Person {
  id: string;
  token: string;
}
export interface Drama {
  id: string;
  channel: string;
  owner: string;
  episodes: string[];
}
export interface Lab {
  urls: { app_user: string; app_worker: string; migrator: string };
  admin: (sql: string, args?: unknown[]) => Promise<Row[]>;
  as: (who: string | null, sql: string, args?: unknown[]) => Promise<Row[]>;
  worker: (sql: string, args?: unknown[]) => Promise<Row[]>;
  workers: pg.Pool;
  has: (relation: string) => Promise<boolean>;
  person: () => Promise<Person>;
  staff: (...roles: string[]) => Promise<Person>;
  report: (id: string, category: string, told?: Told) => Promise<Row>;
  drama: (released?: number) => Promise<Drama>;
  close: () => Promise<void>;
}

type Bind = [sql: string, args: unknown[]];
async function bound(pool: pg.Pool, bind: Bind | null, query: Bind): Promise<Row[]> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    if (bind) await c.query(...bind);
    const r = await c.query<Row>(...query);
    await c.query("commit");
    return r.rows;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
const ACTOR =
  "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)";
const WORKER = "select set_config('try.worker_id', 'test-worker', true)";

type Sql = Lab["admin"];
const hashOf = (token: string): Buffer => createHash("sha256").update(token).digest();
/** One signed-in account with one live session. */
async function person(admin: Sql): Promise<Person> {
  const id = randomUUID();
  const token = randomBytes(32).toString("base64url");
  await admin(
    "insert into app.accounts (id, issuer, subject) values ($1::uuid, 'https://issuer.example', $1::text)",
    [id],
  );
  await admin("insert into app.session_epochs (actor_id, epoch) values ($1, 1)", [id]);
  await admin(
    "insert into app.sessions (account_id, generation, token_hash, expires_at) values ($1, 1, $2, now() + interval '1 hour')",
    [id, hashOf(token)],
  );
  return { id, token };
}
const EPISODES = `insert into app.episodes (drama_id, owner_id, number)
  select $1, $2, n from generate_series(1, $3::int) n returning id`;
const FILES = `with m as (
    insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
    select e.owner_id, e.drama_id, e.id, 'episode', 1, '{x}', 'm/' || e.id, 'ready', encode(sha256(e.id::text::bytea), 'hex'),
      replace(e.id::text, '-', ''), repeat('b', 64), '{}' from app.episodes e where e.drama_id = $1 returning id, episode_id)
  update app.episodes e set media_id = m.id from m where m.episode_id = e.id`;
/** A published drama with six episodes; the first `released` are out. */
async function drama(admin: Sql, released: number): Promise<Drama> {
  const owner = (await person(admin)).id;
  const made = await admin(
    "insert into app.channels (owner_id, name) values ($1, 'Test') returning id",
    [owner],
  );
  const channel = String(made[0]?.id);
  const rows = await admin(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
     values ($1, $2, 'T', 'hi', '{family}', 'U', false, 'published', now()) returning id`,
    [channel, owner],
  );
  const id = String(rows[0]?.id);
  const episodes = (await admin(EPISODES, [id, owner, 6])).map((e) => String(e.id));
  await admin(FILES, [id]);
  await admin(
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number <= $2",
    [id, released],
  );
  return { id, channel, owner, episodes };
}

/** A fresh database of its own. Call `close` in an after hook. */
export async function lab(tag: string): Promise<Lab> {
  await ensureTemplate();
  const db = await cloneDb(tag);
  const { app_user, app_worker, migrator } = db.urls;
  const root = await adminClient(db.name);
  const api = new pg.Pool({ connectionString: app_user, max: 8 });
  const work = new pg.Pool({ connectionString: app_worker, max: 4 });
  let before: Promise<unknown> = Promise.resolve(); // one connection: seeds asked for together run one after another
  const admin: Sql = (sql, args = []) => {
    const mine = before.then(async () => (await root.query<Row>(sql, args)).rows);
    before = Promise.allSettled([mine]);
    return mine;
  };
  const as: Lab["as"] = (who, sql, args = []) =>
    bound(api, who === null ? null : [ACTOR, [who]], [sql, args]);
  return {
    urls: { app_user, app_worker, migrator },
    admin,
    as,
    report: (id, category, told = {}) => report({ as, admin }, { id, category, ...told }),
    workers: work,
    worker: (sql, args = []) => bound(work, [WORKER, []], [sql, args]),
    has: async (relation) =>
      (await admin("select to_regclass($1) is not null as ok", [relation]))[0]?.ok === true,
    person: () => person(admin),
    staff: async (...roles) => {
      const [p, boss] = [await person(admin), await person(admin)];
      await admin(
        "insert into app.staff_roles (account_id, role, ends_at, granted_by) select $1, r, now() + interval '30 days', $2 from unnest($3::text[]) r",
        [p.id, boss.id, roles],
      );
      return p;
    },
    drama: (released = 6) => drama(admin, released),
    close: async () => {
      await Promise.all([api.end(), work.end(), root.end()]);
      await db.drop();
    },
  };
}

export interface Answer {
  status: number;
  cache: string | null;
  body: Row;
}
export interface Sender {
  token?: string | undefined;
  key?: string | undefined;
}
export type Call = (route: string, body?: object | null, sender?: Sender) => Promise<Answer>;
function headersOf(method: string, sender: Sender): Record<string, string> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (sender.token !== undefined) headers.authorization = `Bearer ${sender.token}`;
  if (method !== "GET") headers["idempotency-key"] = sender.key ?? randomUUID();
  return headers;
}
/** Calls one API: `route` is "GET /me/reports" under /api/v1. A write carries a new Idempotency-Key unless one is given. */
export const caller =
  (url: string): Call =>
  async (route, body = null, sender = {}) => {
    const [method = "GET", path = ""] = route.split(" ");
    const r = await fetch(`${url}/api/v1${path}`, {
      method,
      headers: headersOf(method, sender),
      body: body === null ? null : JSON.stringify(body),
    });
    const answer: unknown = await r.json();
    const row = typeof answer === "object" ? answer : {};
    return { status: r.status, cache: r.headers.get("cache-control"), body: { ...row } };
  };

export interface Told {
  kind?: string;
  who?: string;
  text?: string;
  key?: string;
}
/** Files one report as the API does and returns its case. A named reporter is counted by the limits. */
async function report(db: Pick<Lab, "as" | "admin">, told: Told & Row): Promise<Row> {
  const receipt = `R${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
  const row = { kind: "drama", text: "x", key: randomUUID(), hash: "a".repeat(64), receipt };
  const sql = "select outcome from app.file_report($1, null, $2)";
  const { who = null, ...rest } = told;
  const keys = who === null ? {} : { viewer: who };
  const [filed] = await db.as(who, sql, [{ ...row, ...rest }, keys]);
  const find =
    "select c.* from app.cases c join app.reports r on r.case_id = c.id where r.receipt = $1";
  const [found] = await db.admin(find, [receipt]);
  if (found === undefined) throw new Error(`the report was not filed: ${String(filed?.outcome)}`);
  return found;
}
