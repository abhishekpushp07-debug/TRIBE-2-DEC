// Saving a report or a claim: the ticket, the sealed contact, and the keys that limits count by.
import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import type { ClaimInput, ReportInput } from "@tribe/validators";
import { sendProblem } from "../../problem";
import { canSeal, marks, reachedAt, seal } from "./contact";
import { noteRefusal, stillRefused } from "./refusals";
import { codeOf, newReceipt } from "./ticket";
import { callerOf } from "./viewer";

interface Filed {
  outcome: "filed" | "replayed" | "conflict" | "category" | "unknown" | "limited";
  receipt: string | null;
  due: Date | null;
  wait: number | null;
}
const hashOf = (input: object): string =>
  createHash("sha256").update(JSON.stringify(input)).digest("hex");

interface Paper {
  sql: string;
  input: object;
  row: object;
  /** Sealed columns of the statement, made for this receipt. */
  sealed: (receipt: string) => unknown[];
}
async function file(req: Request, res: Response, paper: Paper): Promise<void> {
  const wait = stillRefused(req);
  if (wait > 0) {
    reply(res, { outcome: "limited", receipt: null, due: null, wait });
    return;
  }
  const { viewer, keys, key, run } = await callerOf(req, res);
  const receipt = newReceipt();
  const row = { ...paper.row, receipt, key, hash: hashOf(paper.input), viewer };
  const args = [row, ...paper.sealed(receipt), keys];
  const [filed] = (await run((c) => c.query<Filed>(paper.sql, args))).rows;
  if (filed === undefined) throw new Error("no answer from the database");
  if (filed.outcome === "limited") noteRefusal(req, filed.wait ?? 0);
  reply(res, filed);
}

const REFUSED = {
  filed: "INTAKE_UNAVAILABLE",
  replayed: "INTAKE_UNAVAILABLE",
  conflict: "IDEMPOTENCY_CONFLICT",
  category: "VALIDATION_FAILED",
  unknown: "NOT_FOUND",
  limited: "RATE_LIMITED",
} as const;
/** The ticket goes out only for a row that is committed. */
function reply(res: Response, { outcome, receipt, due, wait }: Filed): void {
  if (receipt !== null && (outcome === "filed" || outcome === "replayed")) {
    res.status(201).json({ receipt, code: codeOf(receipt), dueAt: due });
    return;
  }
  const issues = [{ path: "category", code: "unknown" }];
  const extra = outcome === "category" ? { issues } : {};
  const later: Record<string, string> =
    outcome === "limited" ? { "retry-after": String(wait ?? 0) } : {};
  sendProblem(res, REFUSED[outcome], extra, later);
}
/** Private words need a key; without one they are refused, never stored readable. */
function sealable(res: Response): boolean {
  if (canSeal()) return true;
  sendProblem(res, "INTAKE_UNAVAILABLE");
  return false;
}

export async function fileReport(req: Request, res: Response, input: ReportInput): Promise<void> {
  const { contact, about, ...row } = input;
  const person = contact === undefined && about === undefined ? null : { contact, about };
  if (person !== null && !sealable(res)) return;
  await file(req, res, {
    sql: "select * from app.file_report($1, $2, $3)",
    input,
    row,
    sealed: (receipt) => [person && seal(JSON.stringify(person), receipt)],
  });
}

export async function fileClaim(req: Request, res: Response, input: ClaimInput): Promise<void> {
  if (!sealable(res)) return;
  const { claimant, signature, kind, ids, work, proof } = input;
  const phone = await reachedAt(input.reach);
  const [mark, ...older] = marks("claimant", claimant.email.toLowerCase());
  const known = { reached: phone !== undefined, marks: older.map((m) => m.toString("hex")) };
  await file(req, res, {
    sql: "select * from app.file_claim($1, $2, $3, $4)",
    input,
    row: { kind, ids, work, proof, ...known },
    sealed: (receipt) => [seal(JSON.stringify({ ...claimant, phone, signature }), receipt), mark],
  });
}
