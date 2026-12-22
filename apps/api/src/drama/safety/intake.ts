// Saving a report: the ticket, the sealed contact, and the keys that limits count by.
import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { systemClock } from "@tribe/policy";
import type { ReportInput } from "@tribe/validators";
import { db, withActor, withoutActor } from "../../db";
import { addressKey, canSeal, seal } from "./contact";
import { codeOf, holds, newReceipt } from "./ticket";
import { guestOf, sessionHere } from "./viewer";

export interface Filed {
  outcome: "filed" | "replayed" | "conflict" | "category" | "unknown" | "limited" | "unavailable";
  receipt: string | null;
  due: Date | null;
  wait: number | null;
}
type Transaction = Parameters<typeof withoutActor<Filed | undefined>>[1];

export async function save(req: Request, res: Response, input: ReportInput): Promise<Filed> {
  const { contact, ...report } = input;
  if (contact !== undefined && !canSeal())
    return { outcome: "unavailable", receipt: null, due: null, wait: null };
  const session = await sessionHere(req, res);
  const viewer = session?.accountId ?? guestOf(req) ?? undefined;
  const receipt = newReceipt();
  const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const day = systemClock.now().toISOString().slice(0, 10);
  const row = { ...report, receipt, key: req.headers["idempotency-key"], hash, viewer };
  const limits = { address: addressKey(String(req.ip), day), viewer };
  const insert: Transaction = async (c) =>
    (
      await c.query<Filed>("select * from app.file_report($1, $2, $3)", [
        row,
        contact === undefined ? null : seal(contact, receipt),
        limits,
      ])
    ).rows[0];
  const filed = await (session === null
    ? withoutActor(db(), insert)
    : withActor(db(), session.ctx, insert));
  if (filed === undefined) throw new Error("no answer from file_report");
  return filed;
}
/** What the reporter keeps. */
export const ticketOf = (receipt: string, due: Date | null): object => ({
  receipt,
  code: codeOf(receipt),
  dueAt: due,
});

export interface State {
  state: string;
  result: string | null;
  dueAt: Date;
}
/** Null for a number nobody has and for a code that is not its own: the two look the same. */
export async function stateOf(receipt: string, code: string): Promise<State | null> {
  if (!holds(receipt, code)) return null;
  const { rows } = await db().query<State>("select * from app.report_state($1)", [receipt]);
  return rows[0] ?? null;
}
