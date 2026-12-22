// How a creator's request is read and refused. A refusal is thrown, so the transaction it happens in rolls back.
import type { Request, Response } from "express";
import { DatabaseError } from "pg";
import type { ErrorCode } from "@tribe/policy";
import { validate } from "@tribe/validators";
import { answer, command } from "../../commands";
import { sendProblem } from "../../problem";
import type { Action } from "../../receipts/api";
import { isId, refusal, signedIn } from "../shared";

type Session = NonNullable<ReturnType<typeof signedIn>>;

export class Refused extends Error {
  readonly code: ErrorCode;
  readonly extra: Record<string, unknown>;
  constructor(code: ErrorCode, extra: Record<string, unknown> = {}) {
    super(code);
    this.code = code;
    this.extra = extra;
  }
}

// What the database's own rules mean to a creator (0017, 0020).
const CONSTRAINTS: Readonly<Record<string, ErrorCode | undefined>> = {
  channels_owner_id_key: "CHANNEL_EXISTS",
  handles_pkey: "HANDLE_TAKEN",
  handles_reserved: "HANDLE_TAKEN",
  handles_look_excl: "HANDLE_TAKEN",
  dramas_details_check: "DETAILS_MISSING",
  dramas_next_drama_id_fkey: "NOT_FOUND",
  dramas_next_check: "NOT_FOUND",
  episodes_reasons_check: "DETAILS_MISSING",
  episodes_drama_id_number_key: "EPISODE_NUMBER_TAKEN",
  grants_drama_id_fkey: "MOVE_REFUSED", // someone holds access to it
};
const ROW_SECURITY = "42501"; // the owner's own row, so the channel is suspended

function refusedBy(error: unknown): Refused | undefined {
  if (error instanceof Refused) return error;
  if (!(error instanceof DatabaseError)) return undefined;
  const rule = refusal(error);
  if (rule) return new Refused(rule, issueIn(error));
  const reason = CONSTRAINTS[error.constraint ?? ""];
  if (reason) return new Refused(reason);
  return error.code === ROW_SECURITY ? new Refused("CHANNEL_SUSPENDED") : undefined;
}
/** The detail of a rule of 0020 is the issue itself, as JSON; 0162 names all of them at once. */
function issueIn({ detail }: DatabaseError): ConstructorParameters<typeof Refused>[1] {
  if (detail === undefined) return {};
  const issue: unknown = JSON.parse(detail);
  return { issues: Array.isArray(issue) ? issue : [issue] };
}

/** Runs one signed-in request; every refusal in it becomes its problem answer. */
export async function signed(res: Response, run: (me: Session) => Promise<void>): Promise<void> {
  const session = signedIn(res);
  if (!session) return;
  try {
    await run(session);
  } catch (error) {
    const refused = refusedBy(error);
    if (!refused) throw error;
    sendProblem(res, refused.code, refused.extra);
  }
}

export function input<T>(schema: Parameters<typeof validate<T>>[0], req: Request): T {
  const result = validate(schema, req.body);
  if (!result.ok) throw new Refused("VALIDATION_FAILED", { issues: result.issues });
  return result.value;
}

/** An id from the path. One that cannot exist is answered as one that does not. */
export function pathId(req: Request, name = "id"): string {
  const value: unknown = req.params[name];
  if (!isId(value)) throw new Refused("NOT_FOUND");
  return value;
}

/** Where the page before ended in a list by id, or null for the first page. */
export function pageAfter(req: Request): string | null {
  const { after } = req.query;
  if (after === undefined || isId(after)) return after ?? null;
  throw new Refused("VALIDATION_FAILED", { issues: [{ path: "after", code: "invalid" }] });
}

/** The revision the caller last read. */
export function expected(req: Request): number {
  const header = req.headers["if-match"];
  if (header === undefined) throw new Refused("PRECONDITION_REQUIRED");
  const match = /^"?(\d{1,9})"?$/u.exec(header);
  if (!match) throw new Refused("REVISION_CHANGED");
  return Number(match[1]);
}

interface Order<T> extends Action<T> {
  readonly me: Session;
  readonly operation: string;
  /** Everything the caller asked for, the path included: another request under the same key is a conflict. */
  readonly body: unknown;
}
/** One rare creator command, answered again for the same Idempotency-Key. */
export async function perform<T>(req: Request, res: Response, order: Order<T>): Promise<void> {
  const { me, operation, body } = order;
  const key = req.get("idempotency-key");
  answer(res, await command(me.ctx, { operation, key, body }, order));
}
