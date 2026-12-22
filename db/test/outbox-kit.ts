// What the worker's own tests share: a disposable database, waiting events, worker processes and a gate before PostgreSQL.
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { type Socket, connect, createServer } from "node:net";
import { join } from "node:path";
import type { TestContext } from "node:test";
import pg from "pg";
import { adminClient, cloneDb, ensureTemplate } from "../testdb.mjs";

export interface Lab {
  url: string;
  /** The worker's login, and the API's. */
  pool: pg.Pool;
  user: pg.Pool;
  /** The cluster's administrator on this database: row security does not hide a row from it. */
  sql: (text: string, values?: unknown[]) => Promise<pg.QueryResultRow[]>;
  close: () => Promise<void>;
}
export async function lab(tag: string): Promise<Lab> {
  await ensureTemplate();
  const db = await cloneDb(tag);
  const url = db.urls.app_worker;
  const pool = new pg.Pool({ connectionString: url, max: 8 });
  const user = new pg.Pool({ connectionString: db.urls.app_user, max: 2 });
  const admin = await adminClient(db.name);
  return {
    url,
    pool,
    user,
    sql: async (text, values = []) => (await admin.query<pg.QueryResultRow>(text, values)).rows,
    close: async () => {
      await admin.end();
      await Promise.all([pool.end(), user.end()]);
      await db.drop();
    },
  };
}

export const pause = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
export async function until(done: () => Promise<boolean>, ms = 20_000): Promise<boolean> {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    if (await done()) return true;
    await pause(20);
  }
  return false;
}

export interface Running {
  child: ChildProcess;
  out: () => string;
  /** SIGTERM; the exit code. */
  stop: () => Promise<number | null>;
}
/** A worker process of its own; it never outlives the test. */
export function startWorker(
  t: TestContext,
  url: string,
  env: Record<string, string> = {},
): Running {
  const child = spawn(
    process.execPath,
    [join(import.meta.dirname, "../../apps/worker/dist/src/main.js")],
    {
      env: { ...process.env, DATABASE_URL: url, OUTBOX_PROBE_HANDLERS: "1", ...env },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  t.after(() => child.kill("SIGKILL"));
  let text = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (part: Buffer) => (text += part.toString()));
  const stop = async (): Promise<number | null> => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM");
      await once(child, "exit");
    }
    return child.exitCode;
  };
  return { child, out: () => text, stop };
}

/** Joins two connections: when one ends, so does the other. */
function joined(near: Socket, far: Socket): void {
  near.on("error", () => far.destroy()).on("close", () => far.destroy());
  far.on("error", () => near.destroy()).on("close", () => near.destroy());
  near.pipe(far).pipe(near);
}
/** A door in front of PostgreSQL that a test can shut: every open connection ends and no new one gets through. */
export async function gate(
  t: TestContext,
  url: string,
): Promise<{ url: string; shut: () => void; open: () => void; freeze: () => void }> {
  const target = new URL(url);
  const sockets = new Set<Socket>();
  let isOpen = true;
  const server = createServer((near) => {
    if (isOpen) joined(near, connect(Number(target.port || 5432), target.hostname));
    else near.destroy();
    sockets.add(near.on("close", () => sockets.delete(near)));
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("the gate has no port");
  const through = new URL(url);
  through.host = `127.0.0.1:${address.port}`;
  const shut = (): void => {
    isOpen = false;
    for (const s of sockets) s.destroy();
  };
  t.after(() => {
    shut();
    server.close();
  });
  const open = (): void => {
    isOpen = true;
  };
  /** What a lost machine looks like: the connections of now stay open and never answer again; new ones are served. */
  const freeze = (): void => {
    for (const s of sockets) s.unpipe().pause();
  };
  return { url: through.href, shut, open, freeze };
}

/** The 8 kB blocks of the outbox that `work` touches. PostgreSQL counts them when the connection that read them ends. */
export async function blocksOf(db: Lab, work: (pool: pg.Pool) => Promise<void>): Promise<number> {
  const count = async (): Promise<number> => {
    await db.sql("select pg_stat_force_next_flush()");
    const rows = await db.sql(
      `select heap_blks_hit + heap_blks_read + idx_blks_hit + idx_blks_read as n
       from pg_statio_user_tables where relid = 'app.outbox_events'::regclass`,
    );
    return Number(rows[0]?.n);
  };
  const before = await count();
  const own = new pg.Pool({ connectionString: db.url, max: 1 });
  try {
    await work(own);
  } finally {
    await own.end();
  }
  return (await count()) - before;
}
