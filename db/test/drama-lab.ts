// What the drama tests share: a database of their own with its logins, an API process on it, and short ways to ask.
// Everything opened here is closed at the end of the file, passed or not. Test data only.
import { randomBytes, randomUUID } from "node:crypto";
import { after } from "node:test";
import pg from "pg";
import { type SeededAccount, seedAccount, seedDrama } from "@tribe/fixtures";
import { type Api, startApi } from "../../apps/api/dist/test/harness.js";
import { adminClient, cloneDb, urls } from "../testdb.mjs";

export type { SeededAccount } from "@tribe/fixtures";

/** A database row or a JSON answer: the assertions of a test check its fields. */
export type Row = pg.QueryResultRow;
export type Json = Row[string];
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
/** The key of the viewer tickets in every API these tests start. */
export const KEY = randomBytes(32).toString("hex");

const closers: (() => Promise<unknown>)[] = [];
export const atEnd = (close: () => Promise<unknown>): void => {
  closers.unshift(close);
};
after(async () => {
  for (const close of closers) await close();
});

/** The database, for a kit that works beside this one. */
export const clone = await cloneDb("drama");
const { name, drop } = clone;
atEnd(drop);
export const links = { app_user: urls(name).app_user, app_worker: urls(name).app_worker };
const pool = (connectionString: string, max: number) => {
  const p = new pg.Pool({ connectionString, max });
  atEnd(() => p.end());
  return p;
};
export const user = pool(links.app_user, 6);
export const worker = pool(links.app_worker, 4);
/** One more connection that passes row security, for a lock or a look from outside. The caller ends it. */
export const adminOf = (): Promise<pg.Client> => adminClient(name);
export const admin = await adminOf();
atEnd(() => admin.end());

export const newAccount = (): Promise<SeededAccount> => seedAccount(user);
/** A drama with ready files: `released` episodes are out, `drafts` more wait. */
export const newDrama = (owner: string, more: object = {}): Promise<Json> =>
  seedDrama(admin, owner, more);

export async function boot(env: Record<string, string | undefined> = {}): Promise<Api> {
  const api = await startApi({
    DATABASE_URL: links.app_user,
    API_ENABLE_TEST_PROBE: "0",
    VIEWER_TICKET_KEYS: KEY,
    ...env,
  });
  atEnd(() => api.stop());
  return api;
}

export const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
/** A time as the API writes it, in ms. */
export const ms = (time: string | Date): number => new Date(time).getTime();
/** The error a promise ends with, or null when it does not. */
export async function failure(work: Promise<unknown>): Promise<Json> {
  try {
    await work;
    return null;
  } catch (error) {
    return error;
  }
}
/** Does the work for every item, some at a time. */
export async function inLines<T>(
  items: Iterable<T>,
  work: (item: T) => Promise<unknown>,
  lines = 20,
): Promise<void> {
  const rest = [...items].values();
  const line = async () => {
    for (const item of rest) await work(item);
  };
  await Promise.all(Array.from({ length: lines }, line));
}
export const uuid = (): string => randomUUID();
export const uuids = (n: number): Json => Array.from({ length: n }, uuid);
export const rowsOf = async (sql: string, values: unknown[] = []): Promise<Json> =>
  (await admin.query<Row>(sql, values)).rows;
/** The first row. */
export const rowOf = async (sql: string, values: unknown[] = []): Promise<Json> =>
  (await rowsOf(sql, values))[0] ?? {};
export const read = async (r: Response): Promise<Json> => JSON.parse(await r.text());
export const refusal = async (r: Response): Promise<[number, string]> => [
  r.status,
  String((await read(r)).code),
];
/** A module that is built, by its path from the root. */
export const built = (path: string): Promise<Row> =>
  import(new URL(`../../${path}`, import.meta.url).href);

export interface Ask {
  who?: SeededAccount;
  ticket?: string;
  body?: unknown;
  headers?: Record<string, string>;
}
/** One call, "GET /path", as a session, a ticket, both or nobody. */
export function ask(
  api: Api,
  line: string,
  { who, ticket, body, headers = {} }: Ask = {},
): Promise<Response> {
  const [method = "GET", path = ""] = line.split(" ");
  const sent = new Headers(headers);
  if (who) sent.set("authorization", `Bearer ${who.token}`);
  if (ticket !== undefined) sent.set("x-viewer-ticket", ticket);
  if (body === undefined) return fetch(api.url + path, { method, headers: sent });
  sent.set("content-type", "application/json");
  return fetch(api.url + path, { method, headers: sent, body: JSON.stringify(body) });
}

type Statement = [sql: string, values: unknown[]];
async function bound(
  p: pg.Pool,
  settings: Record<string, string>,
  statement: Statement,
): Promise<Row[]> {
  const c = await p.connect();
  try {
    await c.query("begin");
    for (const pair of Object.entries(settings))
      await c.query("select set_config($1, $2, true)", pair);
    const { rows } = await c.query<Row>(...statement);
    await c.query("commit");
    return rows;
  } catch (error) {
    await c.query("rollback");
    throw error;
  } finally {
    c.release();
  }
}
/** One statement of the API's login without an account, in its own commit. */
export const asApi = async (sql: string, values: unknown[] = []): Promise<Row[]> =>
  (await user.query<Row>(sql, values)).rows;
/** One statement as the worker, or as an account through the API's own login. */
export const asWorker = (sql: string, values: unknown[] = []): Promise<Row[]> =>
  bound(worker, { "try.worker_id": "w-test" }, [sql, values]);
export const asActor = (id: string, sql: string, values: unknown[] = []): Promise<Row[]> =>
  bound(user, { "try.actor_id": id, "try.session_epoch": "1" }, [sql, values]);

export const indiaDay = async (back: number): Promise<string> =>
  String(
    (
      await rowOf(
        "select to_char((now() at time zone 'Asia/Kolkata')::date - $1::int, 'YYYY-MM-DD') as day",
        [back],
      )
    ).day,
  );
export const makeDay = (day: string): Promise<Row[]> =>
  asWorker("select app.watch_partition($1::date)", [day]);
/** The end of a pause that nobody has ended. */
export const FOREVER = "9223372036854775807";
/** A pause, a clear or a removal, put there by hand. */
export const span = (
  viewer: string,
  kind: string,
  [from, until, episodes]: [number, number | string, string[]?],
): Promise<Json> =>
  rowsOf(
    "insert into app.watch_spans (viewer_id, kind, from_ms, until_ms, episodes) values ($1, $2, $3, $4, $5)",
    [viewer, kind, from, until, episodes ?? null],
  );
