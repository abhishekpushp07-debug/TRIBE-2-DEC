// A ticket is a number anyone may see and a code only its holder has. The code is worked out from the number under
// SAFETY_KEY, so nothing secret is stored, and the same send asked again gets the same code.
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { TicketInput } from "@tribe/validators";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { marks } from "./contact";
import { bodyOf } from "./kit";

const DIGITS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const spell = (bytes: Buffer, length: number): string =>
  Array.from(bytes.subarray(0, length), (b) => DIGITS.charAt(b % 32)).join("");

export const newReceipt = (): string => "R" + spell(randomBytes(16), 16);
const codes = (receipt: string): string[] => marks("ticket", receipt).map((m) => spell(m, 10));
/** Null without a key: the report counts, but nobody can look it up signed out. */
export const codeOf = (receipt: string): string | null => codes(receipt)[0] ?? null;
/** A number nobody has and a code that is not its own look the same to the caller: both are simply no ticket. */
function holds({ receipt, code }: { receipt: string; code: string }): boolean {
  const given = Buffer.from(code.padEnd(10).slice(0, 10));
  const right = codes(receipt).map((c) => timingSafeEqual(Buffer.from(c), given));
  return right.includes(true) && code.length === 10;
}
/** The statement's one row for whoever holds the ticket, else null after the refusal has been sent. */
export async function forHolder<T extends object>(
  req: Request,
  res: Response,
  sql: string,
): Promise<T | null> {
  const input = bodyOf(TicketInput, req, res);
  if (input === null) return null;
  const rows = holds(input) ? (await db().query<T>(sql, [input.receipt])).rows : [];
  const out = rows[0] ?? null;
  if (out === null) sendProblem(res, "NOT_FOUND");
  return out;
}
