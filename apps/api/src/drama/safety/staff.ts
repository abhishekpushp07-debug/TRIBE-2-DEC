// The two doors of the safety endpoints: a member with a live session, and staff (VD-721) with an active role, a session
// of their own and a sign-in of the last 12 hours. The head puts the front door's strict session check here at the merge.
import type { Response } from "express";
import type { PoolClient } from "pg";
import type { ErrorCode } from "@tribe/policy";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import type { Session } from "../../session";
import { signedIn } from "../shared";
import { answering } from "./kit";

type Work = (c: PoolClient, session: Session) => Promise<object | null>;

async function run(res: Response, work: Work, end: { status: number; empty: ErrorCode }) {
  const session = signedIn(res);
  if (session === null) return;
  await answering(res, async () => {
    const out = await withActor(db(), session.ctx, (c) => work(c, session));
    if (out === null) sendProblem(res, end.empty);
    else res.status(end.status).json(out);
  });
}

/** Runs `work` as the caller in one transaction and sends its value; null is NOT_FOUND. */
export const asMember = (res: Response, work: Work, status = 200): Promise<void> =>
  run(res, work, { status, empty: "NOT_FOUND" });

/** The same behind the staff door. A refusal is committed with its audit row, then answered. */
export function asStaff(res: Response, work: Work, status = 200): Promise<void> {
  const behindDoor: Work = async (c, session) => {
    const door = "select app.staff_enter($1) as open";
    const { rows } = await c.query<{ open: boolean }>(door, [session.sessionId]);
    return rows[0]?.open === true ? await work(c, session) : null;
  };
  return run(res, behindDoor, { status, empty: "FORBIDDEN" });
}

/** Work of one statement whose first row is the answer. */
export const oneRow =
  (sql: string, args: readonly unknown[]): Work =>
  async (c) => {
    const { rows } = await c.query<Record<string, unknown>>(sql, [...args]);
    return rows[0] ?? null;
  };
/** Work of one statement whose rows are the answer's items. */
export const allRows =
  (sql: string, args: readonly unknown[] = []): Work =>
  async (c) => ({ items: (await c.query<Record<string, unknown>>(sql, [...args])).rows });
