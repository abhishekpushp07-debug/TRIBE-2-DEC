import { X509Certificate } from "node:crypto";
import { Pool, type PoolConfig } from "pg";
import { systemClock } from "@tribe/policy";

function databaseTls(host: string, ca: string) {
  if (host === "127.0.0.1" || host === "::1") return false;
  let valid: boolean;
  try {
    valid = new X509Certificate(ca).ca;
  } catch {
    valid = false;
  }
  if (!valid) throw new Error("Invalid CA_CERT");
  return { ca, rejectUnauthorized: true };
}

function databaseEndpoint(value: string): URL {
  const url = URL.parse(value);
  if (!url || !["postgres:", "postgresql:"].includes(url.protocol) || url.hash ||
      !url.hostname || url.hostname.includes("%") || url.port === "0" || url.pathname.length < 2) {
    throw new Error("Invalid DATABASE_URL");
  }
  return url;
}

// D-229: pg parses a connection string after its options, replacing ssl.
// Only the endpoint and login fields reach the driver, never the bound URL.
function databaseOptions(value: string, ca: string): PoolConfig {
  const url = databaseEndpoint(value);
  if (url.username !== "app_user" || !url.password ||
      [...url.searchParams.keys()].some((key) => key !== "sslmode")) {
    throw new Error("Invalid DATABASE_URL");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const ssl = databaseTls(host, ca);
  try {
    return {
      user: url.username, host, ssl, port: Number(url.port || 5432),
      database: decodeURIComponent(url.pathname.slice(1)), password: decodeURIComponent(url.password),
    };
  } catch {
    throw new Error("Invalid DATABASE_URL");
  }
}

let pool: Pool | null = null;
export function db(url = "", ca = ""): Pool {
  if (!pool) {
    pool = new Pool({ ...databaseOptions(url, ca), application_name: "tribe-api", max: 10, connectionTimeoutMillis: 1000, idleTimeoutMillis: 30_000, query_timeout: 1000 });
    // An idle client whose server connection drops emits "error"; unhandled, that would crash the API.
    pool.on("error", (e: Error & { code?: string }) => process.stdout.write(JSON.stringify({ t: systemClock.now().toISOString(), msg: "db_idle_error", code: e.code ?? "error" }) + "\n"));
  }
  return pool;
}
export async function closeDb(): Promise<void> { if (pool) { await pool.end().catch(() => {}); pool = null; } }

// ---- P003 E/F/R/T: request context, transactions and guards (V3 p006 "make a connection safe to reuse") ----
import { inScope, NetworkInTransaction, outbound } from "@tribe/policy";
export { NetworkInTransaction, outbound };
import type { PoolClient } from "pg";

export type ActorContext = Readonly<{ actorId: string; sessionEpoch: number }>;
/** Thrown before any SQL when an identity did not come from resolveContext. */
export class ContextRefused extends Error { override name = "ContextRefused"; }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const verified = new WeakSet<object>();

/**
 * The only way to obtain an ActorContext. `session` must be the server-side session record already looked up and checked
 * by the caller (P004 adds the signed session lookup); nothing a client sends is passed here directly. Anything that is not
 * exactly { actorId: lowercase uuid, sessionEpoch: positive safe integer } is refused.
 */
export function resolveContext(session: unknown): ActorContext {
  if (typeof session !== "object" || session === null || Array.isArray(session)) throw new ContextRefused("no session");
  const keys = Object.keys(session).sort().join(",");
  const { actorId, sessionEpoch } = session as Record<string, unknown>;
  if (keys !== "actorId,sessionEpoch" || typeof actorId !== "string" || !UUID.test(actorId) ||
      typeof sessionEpoch !== "number" || !Number.isSafeInteger(sessionEpoch) || sessionEpoch < 1) throw new ContextRefused("malformed session");
  const ctx = Object.freeze({ actorId, sessionEpoch });
  verified.add(ctx);
  return ctx;
}

async function run<T>(p: Pool, bind: ActorContext | null, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await p.connect();
  let discard = false;
  try {
    await c.query("begin");
    // Transaction-local (third argument true): the values vanish at COMMIT or ROLLBACK, never stay on the pooled connection.
    if (bind) await c.query("select set_config('try.actor_id', $1, true), set_config('try.session_epoch', $2, true)", [bind.actorId, String(bind.sessionEpoch)]);
    const out = await inScope(async () => { const r = await fn(c); await c.query("commit"); return r; });  // scope ends with the transaction
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => { discard = true; });  // a connection that cannot roll back is destroyed, not reused
    throw e;
  } finally {
    c.release(discard);
  }
}
/** One transaction as `ctx`'s actor. Rows of other actors are invisible and unwritable (row security). */
export function withActor<T>(p: Pool, ctx: ActorContext, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  if (typeof ctx !== "object" || ctx === null || !verified.has(ctx)) return Promise.reject(new ContextRefused("identity not from resolveContext"));
  return run(p, ctx, fn);
}
/** One transaction with no actor: every protected table reads as empty. */
export function withoutActor<T>(p: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> { return run(p, null, fn); }

/** EXPLAIN (ANALYZE, BUFFERS) on the caller's connection, so it runs as the app role with its row policies. Tests only. */
export async function explainAnalyze(c: PoolClient, sql: string, params: unknown[] = []): Promise<Record<string, unknown>> {
  return (await c.query(`explain (analyze, buffers, format json) ${sql}`, params)).rows[0]["QUERY PLAN"][0];
}
