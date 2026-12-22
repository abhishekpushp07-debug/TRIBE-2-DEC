// P004 B–G, I, N, O (REQ-1301..1307, 1312, 1313): the command spine used by every later feature (see
// memory/product/try/P004/usage-contract.md). A command runs in ONE transaction as the actor: the idempotency guard,
// the local effect and the outbox intent commit together, or not at all.
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Clock } from "@tribe/policy";
import { type ActorContext, withActor } from "./db";

export type CommandResult = { status: number; ref: Record<string, unknown> };
export type Outcome = { status: number; body: unknown; replayed: boolean } | { conflict: true } | { pending: true } | { unauthenticated: true };

/** Stable JSON: object keys sorted at every depth, so equal bodies hash equally. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
export const sha256 = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");

/** Queue follow-up work in the caller's transaction. op_key is deterministic, so a duplicate intent is one row. */
export async function enqueue(c: PoolClient, clock: Clock, e: { topic: string; opKey: string; actorId?: string | null; subjectId?: string | null; payload?: unknown; delayMs?: number }): Promise<void> {
  await c.query("insert into app.outbox_events (topic, op_key, actor_id, subject_id, payload, run_after) values ($1, $2, $3, $4, $5, $6) on conflict (op_key) do nothing",
    [e.topic, e.opKey, e.actorId ?? null, e.subjectId ?? null, JSON.stringify(e.payload ?? {}), new Date(clock.now().getTime() + (e.delayMs ?? 0))]);
}

/**
 * Run `effect` once per (actor, operation, key). The same key + same body replays the stored outcome; a different body is
 * a conflict; a concurrent duplicate waits on the unique index until the first commits and then replays. `render` turns
 * the stored reference into the response body, so short-lived values (signed links) are derived fresh on every replay
 * and never stored (REQ-1306; a CHECK on response_ref refuses secret-like keys).
 */
export async function runCommand(pool: Pool, ctx: ActorContext, operation: string, key: string, body: unknown,
  effect: (c: PoolClient) => Promise<CommandResult>, render: (ref: Record<string, unknown>) => unknown): Promise<Outcome> {
  const hash = sha256(canonical(body));
  return withActor(pool, ctx, async (c) => {
    if (!(await c.query("select app.epoch_ok() ok")).rows[0].ok) return { unauthenticated: true } as const;  // logged out everywhere
    // Both timestamps use the transaction start, including a renewal. A replay never extends it.
    const ins = await c.query(`
      insert into app.idempotency_keys as stored (actor_id, operation, key, request_hash, expires_at)
      values ($1, $2, $3, $4, now() + interval '24 hours')
      on conflict (actor_id, operation, key) do update
      set request_hash = excluded.request_hash, status = 'pending',
          response_status = null, response_ref = null,
          created_at = excluded.created_at, expires_at = excluded.expires_at
      where stored.expires_at <= excluded.created_at
      returning id`, [ctx.actorId, operation, key, hash]);
    if (ins.rowCount === 1) {
      const r = await effect(c);
      await c.query("update app.idempotency_keys set status = 'done', response_status = $2, response_ref = $3 where id = $1", [ins.rows[0].id, r.status, JSON.stringify(r.ref)]);
      return { status: r.status, body: render(r.ref), replayed: false };
    }
    const prev = (await c.query("select request_hash, status, response_status, response_ref from app.idempotency_keys where actor_id = $1 and operation = $2 and key = $3", [ctx.actorId, operation, key])).rows[0];
    if (!prev) return { pending: true } as const;
    if (prev.request_hash !== hash) return { conflict: true } as const;
    if (prev.status !== "done") return { pending: true } as const;
    return { status: prev.response_status, body: render(prev.response_ref), replayed: true };
  });
}

export type Intake = "accepted" | "duplicate" | "review";
/** Durable intake after the signature passed: bind the verified channel, insert once, enqueue apply in the same commit. */
export async function intake(pool: Pool, clock: Clock, channel: string, merchant: string, eventId: string, raw: Buffer, payload: unknown): Promise<Intake> {
  const digest = sha256(raw);
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('try.channel', $1, true)", [channel]);
    const ins = await c.query("insert into app.provider_inbox (channel, merchant, event_id, digest, payload, received_at) values ($1, $2, $3, $4, $5, $6) on conflict (channel, merchant, event_id) where state <> 'review' do nothing returning id",
      [channel, merchant, eventId, digest, JSON.stringify(payload), clock.now()]);
    let out: Intake;
    if (ins.rowCount === 1) { await enqueue(c, clock, { topic: "inbox.apply", opKey: `inbox:${channel}:${merchant}:${eventId}`, subjectId: ins.rows[0].id }); out = "accepted"; }
    else {
      const prev = (await c.query("select digest from app.provider_inbox where channel = $1 and merchant = $2 and event_id = $3 and state <> 'review'", [channel, merchant, eventId])).rows[0];
      if (prev.digest === digest) out = "duplicate";
      else {  // one review row per distinct digest: a repeated mismatch adds nothing
        const seen = await c.query("select 1 from app.provider_inbox where channel = $1 and merchant = $2 and event_id = $3 and state = 'review' and digest = $4", [channel, merchant, eventId, digest]);
        if (!seen.rowCount) await c.query("insert into app.provider_inbox (channel, merchant, event_id, digest, payload, received_at, state) values ($1, $2, $3, $4, $5, $6, 'review')", [channel, merchant, eventId, digest, JSON.stringify(payload), clock.now()]);
        out = "review";
      }
    }
    await c.query("commit");
    return out;
  } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
}
