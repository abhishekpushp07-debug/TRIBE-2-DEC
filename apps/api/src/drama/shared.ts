// Shared by every drama lane (plan 07): the contract entry type, the signed-in guards and the id check.
import type { Type } from "@nestjs/common";
import type { Response } from "express";
import { DatabaseError } from "pg";
import type { ErrorCode } from "@tribe/policy";
import type { sendProblem } from "../problem";
import type { Session } from "../session";

export { signedIn, strict } from "../session";
export type Controllers = Type[];
/** One line of the contract: the same shape as the entries in openapi.ts. */
export interface Operation {
  method: "get" | "post" | "put" | "patch" | "delete";
  path: string;
  operationId: string;
  summary: string;
  parameters?: readonly unknown[];
  security?: readonly unknown[];
  requestBody?: unknown;
  responses: Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
export const isId = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

const isSession = (value: unknown): value is Session =>
  typeof value === "object" && value !== null && "sessionId" in value;
/** The caller's live session, or null. Nothing is sent. */
export function sessionOf(res: Response): Session | null {
  const held: unknown = res.locals.session;
  return isSession(held) ? held : null;
}

/** VD-118.05: the one mark of drama `d` (0111), joined as `k`. "completed" is what the mark says, not what the creator said. */
export const MARKED = "cross join lateral app.drama_mark(d) k";
export const MARK = "to_jsonb(k) as mark, k.word = 'complete' as completed";
export interface Mark {
  word: "soon" | "running" | "paused" | "complete";
  released: number;
  planned: number | null;
}

// The database's own refusals (0017, 0018, 0020, 0111), as answers.
const REFUSED: Record<string, ErrorCode> = {
  TR001: "EPISODE_NUMBER_FROZEN",
  TR002: "REMOVED_BY_PLATFORM",
  TR003: "FREE_EPISODES_FIRST",
  TR004: "VIDEO_NOT_READY",
  TR005: "MOVE_REFUSED",
  TR006: "DECLARATION_FINAL",
  TR007: "EPISODES_STAY_FREE",
  TR106: "SEASON_BACKWARDS", // 0106
  TR162: "RELEASE_HELD",
  // Safety (0035 to 0039)
  TS001: "NOT_FOUND",
  TS002: "REVISION_CHANGED",
  TS003: "FORBIDDEN",
  TS004: "MOVE_REFUSED",
  TS005: "REQUEST_OPEN",
  TS006: "RULES_NOT_ACCEPTED",
  TS007: "DETAILS_MISSING",
  TS008: "CHANNEL_PAUSED",
  TS009: "UPLOAD_LIMIT",
  TS010: "RATE_LIMITED",
  TS011: "VALIDATION_FAILED",
  TS012: "CHANNEL_ENDED",
};
const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;
/**
 * What the database's own refusal says besides its code, as JSON: the wrong field, several at once (0162), or members of the
 * answer such as `until`.
 */
export function extraIn(error: unknown): NonNullable<Parameters<typeof sendProblem>[2]> {
  if (!(error instanceof DatabaseError) || error.detail === undefined) return {};
  const said: unknown = JSON.parse(error.detail);
  if (Array.isArray(said)) return { issues: said };
  if (!isObject(said)) return {};
  return "path" in said ? { issues: [said] } : { ...said };
}
export function refusal(error: unknown): ErrorCode | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" && Object.hasOwn(REFUSED, error.code)
    ? REFUSED[error.code]
    : undefined;
}
