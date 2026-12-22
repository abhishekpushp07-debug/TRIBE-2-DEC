// What the social endpoints share about requests and the database's refusals.
import type { Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { validate } from "@tribe/validators";
import { sendProblem } from "../../problem";
import type { Session } from "../../session";
import { Refused } from "../catalogue/reply";
import { isId, signedIn } from "../shared";

/** The caller's live session with well-formed ids in the path, or null after the refusal has been sent. */
export function caller(res: Response, ...ids: string[]): Session | null {
  const session = signedIn(res);
  if (!session || ids.every(isId)) return session;
  sendProblem(res, "NOT_FOUND");
  return null;
}
/** The answer, or NOT_FOUND when there is none. */
export function reply(res: Response, body: object | null | undefined): void {
  if (body) res.status(200).json(body);
  else sendProblem(res, "NOT_FOUND");
}

/** "a,b,c" as 1 to `max` ids, or null when it is anything else. */
export function idList(value: unknown, max: number): string[] | null {
  if (typeof value !== "string") return null;
  const ids = value.split(",");
  return ids.length <= max && ids.every(isId) ? ids : null;
}

/** The checked body, or null after the refusal has been sent. A missing body is an empty one. */
export function sentBody<T>(
  res: Response,
  schema: Parameters<typeof validate<T>>[0],
  body: unknown,
): T | null {
  const sent = validate(schema, body ?? {});
  if (sent.ok) return sent.value;
  sendProblem(res, "VALIDATION_FAILED", { issues: sent.issues });
  return null;
}

/** The widest sort values of a page: seconds of a time, a count, a place in a list. */
export const WIDEST = { time: 1e11, count: 2 ** 31 - 1, place: 9.2e18 } as const;
/** A page's end: the sort value and the id of its last row. What the column cannot hold is no page's end. */
export type Cursor = [string, string] | [null, null];
const CURSOR = /^(-?\d{1,20}(?:\.\d{1,16000})?)_([0-9a-f-]{36})$/u;
export function cursor(value: unknown, kind: keyof typeof WIDEST): Cursor {
  const [, place, id] = typeof value === "string" ? (CURSOR.exec(value) ?? []) : [];
  if (place === undefined || !isId(id)) return [null, null];
  return Math.abs(Number(place)) <= WIDEST[kind] ? [place, id] : [null, null];
}
/** Where the page before ended, the start when nothing was sent, or null after a made-up key was refused (ruling 66). */
export function pageEnd(res: Response, after: unknown, kind: keyof typeof WIDEST): Cursor | null {
  const end = cursor(after, kind);
  if (end[0] !== null || after === undefined || after === "") return end;
  sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "after", code: "invalid" }] });
  return null;
}
export interface Page<T> {
  items: Omit<T, "place">[];
  next: string | null;
}
/** Splits the sort value off the rows and names the next page, if the page is full. */
export function paged<T extends { place: string }>(
  rows: T[],
  size: number,
  id: (row: T) => string,
): Page<T> {
  const last = rows.length === size ? rows.at(-1) : undefined;
  return {
    items: rows.map(({ place: _place, ...row }) => row),
    next: last === undefined ? null : `${last.place}_${id(last)}`,
  };
}

// 42501 is row security: the caller cannot see the target. 22023 is a time zone that does not exist. The TR03x codes are raised in
// 0031 to 0034, 0140 and 0141, the TS00x codes by the rules for uploads (0036, 0038).
const REFUSED = {
  "42501": "NOT_FOUND",
  "22023": "VALIDATION_FAILED",
  TR030: "LIST_LIMIT",
  TR031: "MOVE_REFUSED",
  TR032: "FORBIDDEN",
  TR033: "RATE_LIMITED",
  TR034: "EPISODE_LOCKED",
  TR035: "NAME_NEEDED",
  TR036: "LIST_DAY_LIMIT",
  TS006: "RULES_NOT_ACCEPTED",
  TS008: "CHANNEL_PAUSED",
  TS009: "UPLOAD_LIMIT",
} as const satisfies Record<string, ErrorCode>;
const isRefusal = (code: unknown): code is keyof typeof REFUSED =>
  typeof code === "string" && Object.hasOwn(REFUSED, code);

function refused(res: Response, error: unknown): null {
  if (error instanceof Refused) {
    sendProblem(res, error.code, error.extra);
    return null;
  }
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (!isRefusal(code)) throw error;
  sendProblem(res, REFUSED[code], {}, code === "TR033" ? { "retry-after": "60" } : {});
  return null;
}
/** Runs one write; a refusal, the database's or one thrown in it, becomes the answer, and null means one was sent. */
export const written = <T>(res: Response, write: () => Promise<T>): Promise<T | null> =>
  write().catch((error: unknown) => refused(res, error));
