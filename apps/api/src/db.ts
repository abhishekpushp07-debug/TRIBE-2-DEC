import { types } from "node:util";
import { Pool } from "pg";
import { systemClock } from "@tribe/policy";
import { databaseOptions } from "./postgres/api";

let pool: Pool | null = null;
export function db(url = "", ca = ""): Pool {
  if (!pool) {
    pool = new Pool({ ...databaseOptions(url, ca, "app_user"), application_name: "tribe-api", max: 10, connectionTimeoutMillis: 1000, idleTimeoutMillis: 30_000, query_timeout: 1000 });
    // An idle client whose server connection drops emits "error"; unhandled, that would crash the API.
    // pg-pool takes its own listener off while a client is in use, so a connection lost in the middle of a statement needs this one.
    pool.on("connect", (c) => c.on("error", () => undefined));
    pool.on("error", (e: Error & { code?: string }) => process.stdout.write(JSON.stringify({ t: systemClock.now().toISOString(), msg: "db_idle_error", code: e.code ?? "error" }) + "\n"));
  }
  return pool;
}
export async function closeDb(): Promise<void> { if (pool) { await pool.end().catch(() => {}); pool = null; } }

// ---- P003 E/F/R: request context, transactions and guards (V3 p006 "make a connection safe to reuse") ----
import { inScope, NetworkInTransaction, outbound } from "@tribe/policy";
export { NetworkInTransaction, outbound };
import type { PoolClient } from "pg";

export type ActorContext = Readonly<{ actorId: string; sessionEpoch: number }>;
/** Thrown before any SQL when an identity did not come from resolveContext. */
export class ContextRefused extends Error { override name = "ContextRefused"; }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const verified = new WeakSet<object>();

function sessionField(record: object, key: keyof ActorContext): unknown {
  const field = Object.getOwnPropertyDescriptor(record, key);
  if (!field?.enumerable || !Object.hasOwn(field, "value")) throw new ContextRefused("malformed session");
  return field.value;
}

/**
 * The only way to obtain an ActorContext. `session` must be the server-side session record already looked up and checked
 * by the caller (P004 adds the signed session lookup); nothing a client sends is passed here directly. Anything that is not
 * exactly { actorId: lowercase uuid, sessionEpoch: positive safe integer } is refused.
 */
export function resolveContext(session: unknown): ActorContext {
  if (typeof session !== "object" || session === null) throw new ContextRefused("no session");
  // Even inspecting a revoked proxy as an array can throw before validation.
  if (types.isProxy(session)) throw new ContextRefused("malformed session");
  if (Array.isArray(session)) throw new ContextRefused("no session");
  const prototype = Object.getPrototypeOf(session);
  if ((prototype !== null && prototype !== Object.prototype) || Reflect.ownKeys(session).length !== 2)
    throw new ContextRefused("malformed session");
  const actorId = sessionField(session, "actorId");
  const sessionEpoch = sessionField(session, "sessionEpoch");
  if (typeof actorId !== "string" || !UUID.test(actorId) ||
      typeof sessionEpoch !== "number" || !Number.isSafeInteger(sessionEpoch) || sessionEpoch < 1) throw new ContextRefused("malformed session");
  const ctx = Object.freeze({ actorId, sessionEpoch });
  verified.add(ctx);
  return ctx;
}

class TransactionRolledBack extends Error {
  override name = "TransactionRolledBack";
}

async function run<T>(p: Pool, bind: ActorContext | null, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await p.connect();
  let discard = false;
  try {
    await c.query("begin");
    // Transaction-local (third argument true): the values vanish at COMMIT or ROLLBACK, never stay on the pooled connection.
    if (bind) await c.query("select set_config('try.actor_id', $1, true), set_config('try.session_epoch', $2, true)", [bind.actorId, String(bind.sessionEpoch)]);
    // After a caught statement error PostgreSQL answers COMMIT with a ROLLBACK tag.
    let committed = false;
    const out = await inScope(async () => {
      const value = await fn(c);
      committed = (await c.query("commit")).command === "COMMIT";
      return value;
    });
    if (committed) return out;
  } catch (e) {
    await c.query("rollback").catch(() => { discard = true; });  // a connection that cannot roll back is destroyed, not reused
    throw e;
  } finally {
    c.release(discard);
  }
  // The server already rolled back. Do not issue a second end-of-transaction command.
  throw new TransactionRolledBack("transaction did not commit");
}
/** One transaction as `ctx`'s actor. Rows of other actors are invisible and unwritable (row security). */
export function withActor<T>(p: Pool, ctx: ActorContext, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  if (typeof ctx !== "object" || ctx === null || !verified.has(ctx)) return Promise.reject(new ContextRefused("identity not from resolveContext"));
  return run(p, ctx, fn);
}
/** One transaction with no actor: every protected table reads as empty. */
export function withoutActor<T>(p: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> { return run(p, null, fn); }
