import { types } from "node:util";
import { Pool, type PoolConfig } from "pg";
import { systemClock } from "@tribe/policy";
import { databaseOptions } from "./postgres/api";
import { Refused } from "./problem";

export function openPool(url: string, ca: string, limits: PoolConfig = {}): Pool {
  const opened = new Pool({ ...limits, ...databaseOptions(url, ca, "app_user"), application_name: "tribe-api" });
  // An idle client whose server connection drops emits "error"; unhandled, that would crash the API.
  // pg-pool takes its own listener off while a client is in use, so a connection lost in the middle of a statement needs one too.
  opened.on("connect", (c) => c.on("error", () => undefined));
  opened.on("error", (e: Error & { code?: string }) => process.stdout.write(JSON.stringify({ t: systemClock.now().toISOString(), msg: "db_idle_error", code: e.code ?? "error" }) + "\n"));
  return opened;
}
/** One connection beside the shared pool, for the two small reads each process makes every three seconds. */
export const watchPool = (url: string, ca: string): Pool =>
  openPool(url, ca, { max: 1, connectionTimeoutMillis: 1000, query_timeout: 1000, allowExitOnIdle: true });
let pool: Pool | null = null;
/** The pool every request shares. main.ts opens it once with the configured limits. */
export const db = (url = "", ca = "", limits: PoolConfig = {}): Pool => (pool ??= openPool(url, ca, limits));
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
    // Begin and identity travel together: one round trip. resolveContext allowed only a lowercase uuid and a whole number,
    // so the text is safe to write in place. Transaction-local (third argument true): the values vanish at COMMIT or
    // ROLLBACK and never stay on the pooled connection. The epoch is checked in the same round trip: under an older one row
    // security hides everything, and an empty list would read as an answer. The refusal gives no reason, so the app renews.
    const bound: unknown = await c.query(bind
      ? `begin; select set_config('try.actor_id', '${bind.actorId}', true), set_config('try.session_epoch', '${bind.sessionEpoch}', true); select app.epoch_ok() as ok`
      : "begin");
    if (bind && !(bound as { rows: { ok?: boolean }[] }[])[2]?.rows[0]?.ok) throw new Refused("SESSION_EXPIRED");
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
