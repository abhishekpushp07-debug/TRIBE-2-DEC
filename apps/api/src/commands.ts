// P004 (specs/P004/usage.md): how a route runs one local command and answers it. receipts/api.ts owns the receipt, the
// transaction and the replay; this file binds it to the API's pool and error catalogue.
import type { Response } from "express";
import type { PoolClient } from "pg";
import type { ErrorCode } from "@tribe/policy";
import { type ActorContext, db, withActor } from "./db";
import { sendProblem } from "./problem";
import { type Action, type Request, type Response as Outcome, runLocal } from "./receipts/api";

/** `render` reads the resource again on every answer; null means the actor can no longer see it. */
export const command = <T>(actor: ActorContext, request: Request, action: Action<T>): Promise<Outcome<T>> =>
  runLocal({ pool: db(), actor, withActor }, request, action);

// A stored outcome is always 2xx, so a status here is the adapter's own refusal.
const REFUSED: Partial<Record<number, ErrorCode>> = {
  400: "IDEMPOTENCY_KEY_REQUIRED", 401: "SESSION_EXPIRED", 409: "IDEMPOTENCY_CONFLICT", 503: "DB_UNAVAILABLE",
};
export function answer(res: Response, out: Outcome<unknown>): void {
  const refusal = out.body === null ? "NOT_FOUND" : REFUSED[out.status];
  if (refusal) return sendProblem(res, refusal);
  res.status(out.status).json(out.body);
}

/** Queue follow-up work for the worker in the caller's transaction. op_key is deterministic, so a duplicate intent is one row. */
export async function enqueue(c: PoolClient, e: { topic: string; opKey: string; actorId?: string; subjectId?: string }): Promise<void> {
  await c.query("insert into app.outbox_events (topic, op_key, actor_id, subject_id) values ($1, $2, $3, $4) on conflict (op_key) do nothing",
    [e.topic, e.opKey, e.actorId, e.subjectId]);
}
