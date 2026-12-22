// Seeds and logins shared by the safety lane's tests. Seeds go in as the cluster's administrator; every checked statement
// runs as the API's or the worker's own login, bound exactly as the programs bind it.
import { execFile } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";
import { adminClient, cloneDb, ensureTemplate } from "../testdb.mjs";

export type Row = Record<string, unknown>;
export interface Person {
  id: string;
  token: string;
}
/** `token` opens the staff pages; `viewer` is the same person's session in the app. */
export interface Staff extends Person {
  viewer: string;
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
  /** One more phone of an account; answers its token. */
  phone: (account: string) => Promise<string>;
  staff: (...roles: string[]) => Promise<Staff>;
  report: (id: string, category: string, told?: Told) => Promise<Row>;
  drama: (released?: number, episodes?: number) => Promise<Drama>;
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
  "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true), set_config('try.staff_session', $2, true)";
const WORKER = "select set_config('try.worker_id', 'test-worker', true)";

type Sql = Lab["admin"];
const hashOf = (token: string): Buffer => createHash("sha256").update(token).digest();
/** One more live session of an account; answers its token. */
async function phone(admin: Sql, account: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await admin(
    "insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at) values ($1, 1, $2, $2, now() + interval '1 hour')",
    [account, hashOf(token)],
  );
  return token;
}
/** One signed-in account with one live session. */
async function person(admin: Sql): Promise<Person> {
  const id = randomUUID();
  await admin("insert into app.accounts (id) values ($1)", [id]);
  await admin("insert into app.session_epochs (actor_id, epoch) values ($1, 1)", [id]);
  return { id, token: await phone(admin, id) };
}
const STAFF = `with m as (insert into app.staff_members (account_id, name) values ($1::uuid, 't' || replace($1::text, '-', '')) returning account_id),
    r as (insert into app.staff_roles (account_id, role, days, asked_by, approved_by, starts_at, ends_at)
      select m.account_id, r, 30, $3, $4, now(), now() + interval '30 days' from m, unnest($5::text[]) r)
  insert into app.staff_sessions (account_id, token_hash) select account_id, $2 from m returning id`;
const EPISODES = `insert into app.episodes (drama_id, owner_id, number)
  select $1, $2, n from generate_series(1, $3::int) n returning id`;
const FILES = `with m as (
    insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
    select e.owner_id, e.drama_id, e.id, 'episode', 1, '{x}', 'm/' || e.id, 'ready', encode(sha256(e.id::text::bytea), 'hex'),
      replace(e.id::text, '-', ''), repeat('b', 64), '{}' from app.episodes e where e.drama_id = $1 returning id, episode_id)
  update app.episodes e set media_id = m.id from m where m.episode_id = e.id`;
/** A published drama with six episodes; the first `released` are out. */
async function drama(admin: Sql, released: number, count: number): Promise<Drama> {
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
  const episodes = (await admin(EPISODES, [id, owner, count])).map((e) => String(e.id));
  await admin(FILES, [id]);
  const release =
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number <= $2 and state = 'draft'";
  for (const last of [Math.min(released, 5), released]) await admin(release, [id, last]);
  return { id, channel, owner, episodes };
}

type Hire = (roles: string[]) => Promise<Staff>;
/** Makes staff: two admins of long ago gave the roles, and `desks` learns the open session. */
export function hiring(admin: Sql, desks: Map<string, string>): Hire {
  let bosses: Promise<Person[]> | undefined;
  return async (roles) => {
    bosses ??= Promise.all([person(admin), person(admin)]);
    const given = (await bosses).map((p) => p.id);
    const { id, token: viewer } = await person(admin);
    const token = randomBytes(32).toString("base64url");
    const rows = await admin(STAFF, [id, hashOf(token), ...given, roles]);
    desks.set(id, String(rows[0]?.id));
    return { id, token, viewer };
  };
}

/** `end` answers before the server has closed each connection. Dropping the database then ends the last ones by force, and
 * nobody waits for that message any more. An error of a query, or of a connection that is still in the pool, stays loud. */
function pool(connectionString: string, max: number): pg.Pool {
  const p = new pg.Pool({ connectionString, max });
  p.on("connect", (c) =>
    c.on("error", () => {
      // the message nobody waits for
    }),
  );
  return p;
}

type Clone = Awaited<ReturnType<typeof cloneDb>>;
/** A fresh database of its own, or one that another kit made and drops. Call `close` in an after hook. */
export async function lab(tag: string, given?: Clone): Promise<Lab> {
  await ensureTemplate();
  const db = given ?? (await cloneDb(tag));
  const { app_user, app_worker, migrator } = db.urls;
  const root = await adminClient(db.name);
  const [api, work] = [pool(app_user, 5), pool(app_worker, 3)];
  let before: Promise<unknown> = Promise.resolve(); // one connection: seeds asked for together run one after another
  const admin: Sql = (sql, args = []) => {
    const mine = before.then(async () => (await root.query<Row>(sql, args)).rows);
    before = Promise.allSettled([mine]);
    return mine;
  };
  const desks = new Map<string, string>(); // whose staff session `as` binds
  const hire = hiring(admin, desks);
  const as: Lab["as"] = (who, sql, args = []) =>
    bound(api, who === null ? null : [ACTOR, [who, desks.get(who) ?? ""]], [sql, args]);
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
    phone: (account) => phone(admin, account),
    staff: (...roles) => hire(roles),
    drama: (released = 6, episodes = 6) => drama(admin, released, episodes),
    close: async () => {
      await Promise.all([api.end(), work.end(), root.end()]);
      if (!given) await db.drop();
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
  /** The viewer ticket of a phone nobody signed in on. */
  ticket?: string | undefined;
}
export type Call = (route: string, body?: object | null, sender?: Sender) => Promise<Answer>;
function headersOf(method: string, sender: Sender): Record<string, string> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (sender.token !== undefined) headers.authorization = `Bearer ${sender.token}`;
  if (method !== "GET") headers["idempotency-key"] = sender.key ?? randomUUID();
  if (sender.ticket !== undefined) headers["x-viewer-ticket"] = sender.ticket;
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

const isRow = (x: unknown): x is Row => typeof x === "object" && x !== null;
/** The rows of a list, in an answer or in one of its members. */
export const rowsOf = (list: unknown): Row[] => (Array.isArray(list) ? list.filter(isRow) : []);
/** An answer without the one part that differs each time. */
export const shown = (a: Answer): string => JSON.stringify({ ...a.body, correlationId: 0 });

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

interface Removal {
  d: Drama;
  staff: Staff;
  caseId: string;
}
/** A drama that a reviewer removed after a report. */
export async function removal(
  db: Lab,
  told: { strike?: boolean; drama?: Drama } = {},
): Promise<Removal> {
  const d = told.drama ?? (await db.drama());
  const staff = await db.staff("reviewer");
  const c = await db.report(d.id, "violence");
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  const decide = "select app.case_decide($1, 2, 'remove', $2)";
  await db.as(staff.id, decide, [c.id, told.strike ?? false]);
  return { d, staff, caseId: String(c.id) };
}

/** A drama whose creator has a session: a new person, or one who signed up. The first `released` of its six episodes are out. */
export async function owned(
  db: Lab,
  released = 6,
  person?: Person,
): Promise<{ d: Drama; owner: Person }> {
  const [d, owner] = [await db.drama(released), person ?? (await db.person())];
  await db.admin("update app.channels set owner_id = $2 where id = $1", [d.channel, owner.id]);
  for (const table of ["dramas", "drama_rights", "episodes", "media_assets"]) {
    const column = table === "dramas" ? "id" : "drama_id";
    const sql = `update app.${table} set owner_id = $2 where ${column} = $1`;
    await db.admin(sql, [d.id, owner.id]);
  }
  return { d, owner };
}

/** Runs one operator command of the built worker; returns what it printed. */
export async function ops(db: Lab, ...args: string[]): Promise<string> {
  const env = { ...process.env, DATABASE_URL: db.urls.app_worker };
  const command = ["apps/worker/dist/src/ops.js", ...args];
  return (await promisify(execFile)(process.execPath, command, { env })).stdout.trim();
}
/** Signs somebody in again whose sessions were ended. */
export async function signIn(db: Lab, id: string): Promise<void> {
  await db.admin("update app.session_epochs set epoch = 1 where actor_id = $1", [id]);
  await db.admin("update app.sessions set revoked_at = null where account_id = $1", [id]);
}
