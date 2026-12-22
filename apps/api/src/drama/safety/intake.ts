// Saving a report: the receipt, the sealed contact, and the keys that limits count by.
import { createHash, randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { systemClock } from "@tribe/policy";
import type { ReportInput } from "@tribe/validators";
import { db, withActor, withoutActor } from "../../db";
import { addressKey, canSeal, seal } from "./contact";
import { guestOf, sessionHere } from "./viewer";

const DIGITS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const newReceipt = (): string =>
  "R" + Array.from(randomBytes(16), (b) => DIGITS.charAt(b % 32)).join("");

export interface Filed {
  outcome: "filed" | "replayed" | "conflict" | "category" | "unknown" | "limited" | "unavailable";
  receipt: string | null;
  wait: number | null;
}
type Transaction = Parameters<typeof withoutActor<Filed | undefined>>[1];

export async function save(req: Request, res: Response, input: ReportInput): Promise<Filed> {
  const { contact, ...report } = input;
  if (contact !== undefined && !canSeal())
    return { outcome: "unavailable", receipt: null, wait: null };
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

export async function stateOf(receipt: string): Promise<string | null> {
  const sql = "select app.report_state($1) as state";
  const { rows } = await db().query<{ state: string | null }>(sql, [receipt]);
  return rows[0]?.state ?? null;
}
