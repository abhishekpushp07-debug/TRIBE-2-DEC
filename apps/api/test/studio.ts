// The world of the upload tests: the built API on a cloned database, in front of the strict store or a real S3 server.
// Dramas are seeded as the API's own login, so row security is on for every seeded row too.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool, type Client } from "pg";
import { openStore, type Store } from "@tribe/store";
import { front, type Front } from "@tribe/store/dist/test/front";
import { startApi, type Api } from "./harness";

export const PART = 8 * 1024 * 1024;
/** One part, and three. */
export const small = Buffer.from("one short film");
export const film = Buffer.concat([Buffer.alloc(PART, 1), Buffer.alloc(PART, 2), small]);
export interface Person {
  id: string;
  token: string;
}
export interface Grant {
  number: number;
  url: string;
  headers: Record<string, string>;
}
/** What the tests read from any answer of an upload door. */
export interface Answer {
  status: number;
  body: {
    id: string;
    state: string;
    expires_at: string;
    uploads: { id: string; kind: string; episode_id?: string }[];
    code?: string;
    max_bytes?: number;
    day_max?: number;
    /** When this many files find room again. */
    opens_at?: string;
    /** Of a set: the episode of each file. */
    files: { episode_id: string | null }[];
    missing?: number[];
    present?: number[];
    parts: Grant[];
    job?: { step: string; percent: number };
    accessToken?: string;
  };
}
export interface Row {
  state: string;
  object_key: string;
  upload_id: string;
  reason: string | null;
  expires_at: Date;
  jobs: number;
}
interface Started {
  who: Person;
  drama: string;
  episode: string;
  id: string;
}
type Mine = Pick<Started, "who" | "id">;
interface Asked {
  number: number;
  checksum: string;
}

const isBody = (value: unknown): value is Answer["body"] =>
  typeof value === "object" && value !== null;
const sha = (body: Buffer) => createHash("sha256").update(body).digest("base64");
/** Cut a file as a phone does. */
export function cut(file: Buffer): Buffer[] {
  const count = Math.ceil(file.length / PART);
  return Array.from({ length: count }, (_, i) => file.subarray(i * PART, (i + 1) * PART));
}
/** How a start names this file. */
export const plan = (file: Buffer, about: object): object => ({
  type: "video/mp4",
  bytes: file.length,
  ...about,
});
/** These parts of the file with their checksums, all of them when none are named. */
export function asked(file: Buffer, numbers?: number[]): Asked[] {
  const all = cut(file).map((piece, i) => ({ number: i + 1, checksum: sha(piece) }));
  return numbers ? all.filter(({ number }) => numbers.includes(number)) : all;
}
/** Eight at a time: the API has ten database connections, and a test is not a load run. */
export async function inWaves<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const done: R[] = [];
  for (let i = 0; i < items.length; i += 8) {
    done.push(...(await Promise.all(items.slice(i, i + 8).map(work))));
  }
  return done;
}
/** Sends one part to its address, straight to the store. */
export async function send({ url, headers }: Omit<Grant, "number">, body: Buffer): Promise<number> {
  const kept = Object.entries(headers).filter(([name]) => name !== "content-length");
  const reply = await fetch(url, { method: "PUT", headers: kept, body: new Uint8Array(body) });
  await reply.arrayBuffer();
  return reply.status;
}

async function signIn(pool: Pool): Promise<Person> {
  const token = randomBytes(32).toString("base64url");
  const digest = createHash("sha256").update(token).digest();
  const { rows } = await pool.query<{ account_id: string }>(
    "select account_id from app.sign_in('https://issuer.test', $1, null, $2, false, 3600)",
    [randomUUID(), digest],
  );
  return { id: rows[0]?.account_id ?? "", token };
}

const ACTOR =
  "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true) as id";
const CHANNEL =
  "insert into app.channels (owner_id, name) values ($1, 'Test') on conflict do nothing";
const DRAMA = `insert into app.dramas (channel_id, owner_id, title, language)
  select id, $1, 'Test', 'hi' from app.channels where owner_id = $1 returning id`;
const EPISODE =
  "insert into app.episodes (owner_id, drama_id, number) values ($1, $2, 1) returning id";

/** db/testdb.mjs, handed in because it is plain JavaScript. */
interface Testdb {
  cloneDb: (tag: string) => Promise<Clone>;
  adminClient: (name: string) => Promise<Client>;
}
interface Clone {
  name: string;
  urls: { app_user: string; app_worker: string };
  drop: () => Promise<void>;
}

/** The built API, its store and its people on one cloned database. */
export class Studio {
  readonly api: Api;
  readonly door: Front;
  readonly store: Store;
  /** Sees through row security, to look and to move time. */
  readonly admin: Client;
  readonly db: Clone;
  readonly #pool: Pool;
  constructor(api: Api, door: Front, { db, admin }: { db: Clone; admin: Client }) {
    const store = openStore(door.env);
    assert.ok(store);
    this.api = api;
    this.door = door;
    this.store = store;
    this.admin = admin;
    this.db = db;
    this.#pool = new Pool({ connectionString: db.urls.app_user, max: 2 });
  }

  /** A new account with a live session. */
  person(): Promise<Person> {
    return signIn(this.#pool);
  }
  /** A draft drama with one episode. */
  async drama({ id }: Person): Promise<{ drama: string; episode: string }> {
    const c = await this.#pool.connect();
    const run = async (sql: string, ...args: string[]) =>
      (await c.query<{ id: string }>(sql, [id, ...args])).rows[0]?.id ?? "";
    try {
      await c.query("begin");
      await run(ACTOR);
      await run(CHANNEL);
      const drama = await run(DRAMA);
      const episode = await run(EPISODE, drama);
      await c.query("commit");
      return { drama, episode };
    } finally {
      c.release();
    }
  }
  /** A month old, without a strike, one drama out: such a creator may send more in a day than a new one (0036). */
  async proven({ id }: Person, drama: string): Promise<void> {
    const month = "update app.accounts set created_at = now() - interval '31 days' where id = $1";
    await this.admin.query(month, [id]);
    await this.admin.query("update app.dramas set published_at = now() where id = $1", [drama]);
  }
  /** `line` is the method and the path below /api/v1/. */
  async call(
    who: Person | null,
    line: string,
    { body, key }: { body?: object; key?: string } = {},
  ): Promise<Answer> {
    const [method = "", path = ""] = line.split(" ");
    const headers: Record<string, string> = { "idempotency-key": key ?? randomUUID() };
    if (who) headers.authorization = `Bearer ${who.token}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const sent = body === undefined ? {} : { body: JSON.stringify(body) };
    const reply = await fetch(`${this.api.url}/api/v1/${path}`, { method, headers, ...sent });
    const found = await reply.json();
    assert.ok(isBody(found));
    return { status: reply.status, body: found };
  }
  /** Starts these files in one call and gives their ids. */
  async start(who: Person, drama: string, files: object[]): Promise<[string, ...string[]]> {
    const made = await this.call(who, `POST dramas/${drama}/uploads`, { body: { files } });
    assert.equal(made.status, 201);
    const [first, ...others] = made.body.uploads.map((upload) => upload.id);
    assert.ok(first !== undefined);
    return [first, ...others];
  }
  /** A creator with a drama and one open upload of `file` for its episode. */
  async begin(file: Buffer): Promise<Started> {
    const who = await this.person();
    const { drama, episode } = await this.drama(who);
    const [id] = await this.start(who, drama, [
      plan(file, { kind: "episode", episode_id: episode }),
    ]);
    return { who, drama, episode, id };
  }
  /** Addresses for parts of the file: all of them when no numbers are named. */
  async grants({ who, id }: Mine, file: Buffer, numbers?: number[]): Promise<Grant[]> {
    const body = { parts: asked(file, numbers) };
    const got = await this.call(who, `POST uploads/${id}/parts`, { body });
    assert.equal(got.status, 200, JSON.stringify(got.body));
    return got.body.parts;
  }
  /** The first address of an upload. */
  async first(mine: Mine, file: Buffer): Promise<Grant> {
    const [grant] = await this.grants(mine, file, [1]);
    assert.ok(grant);
    return grant;
  }
  /** Sends these parts of the file, all of them when none are named. */
  async fill(mine: Mine, file: Buffer, numbers?: number[]): Promise<void> {
    const pieces = cut(file);
    const grants = await this.grants(mine, file, numbers);
    assert.equal(grants.length, numbers?.length ?? pieces.length);
    const sent = grants.map((grant) => send(grant, pieces[grant.number - 1] ?? file));
    for (const status of await Promise.all(sent)) assert.equal(status, 200);
  }
  /** `count` uploads of one small part, four to a creator, that wait for their finish. */
  async crowd(count: number): Promise<Mine[]> {
    const creators = Array.from({ length: Math.ceil(count / 4) }, (_, i) => i);
    const groups = await inWaves(creators, async () => {
      const who = await this.person();
      const { drama } = await this.drama(who);
      const files = Array.from({ length: 4 }, () => plan(small, { kind: "trailer" }));
      return (await this.start(who, drama, files)).map((id) => ({ who, id }));
    });
    const all = groups.flat().slice(0, count);
    await inWaves(all, (mine) => this.fill(mine, small));
    return all;
  }
  async row(id: string): Promise<Row> {
    const { rows } = await this.admin.query<Row>(
      `select state, object_key, upload_id, reason, expires_at,
         (select count(*)::int from app.media_jobs j where j.asset_id = m.id) as jobs
       from app.media_assets m where id = $1`,
      [id],
    );
    assert.ok(rows[0]);
    return rows[0];
  }
  /** How an upload ended: its state, its jobs, and whether the store holds a file. */
  async end(id: string): Promise<string> {
    const { state, jobs, object_key: key } = await this.row(id);
    return `${state} ${jobs} ${(await this.store.head(key)) ? "file" : "no file"}`;
  }
  async close(): Promise<void> {
    await this.api.stop();
    await this.#pool.end();
    await this.admin.end();
    this.door.close();
    await this.db.drop();
  }
}

export async function studio(
  tag: string,
  { cloneDb, adminClient }: Testdb,
  env: Record<string, string> = {},
): Promise<Studio> {
  const db = await cloneDb(tag);
  const admin = await adminClient(db.name);
  const door = await front();
  const api = await startApi({ DATABASE_URL: db.urls.app_user, ...door.env, ...env });
  return new Studio(api, door, { db, admin });
}
