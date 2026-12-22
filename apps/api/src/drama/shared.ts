// Shared by every drama lane (plan 07): the contract entry type, the signed-in guard and the id check.
import type { Type } from "@nestjs/common";
import type { Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { sendProblem } from "../problem";
import type { Session } from "../session";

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
/** The caller's live session, or null after the refusal has been sent. */
export function signedIn(res: Response): Session | null {
  const held: unknown = res.locals.session;
  if (isSession(held)) return held;
  sendProblem(res, res.locals.sessionRefused === true ? "SESSION_EXPIRED" : "NOT_AUTHENTICATED");
  return null;
}

// The database's own refusals (0017, 0018, 0020), as answers.
const REFUSED: Record<string, ErrorCode> = {
  TR001: "EPISODE_NUMBER_FROZEN",
  TR002: "REMOVED_BY_PLATFORM",
  TR003: "FREE_EPISODES_FIRST",
  TR004: "VIDEO_NOT_READY",
  TR005: "MOVE_REFUSED",
  TR006: "DECLARATION_FINAL",
  TR007: "EPISODES_STAY_FREE",
};
export function refusal(error: unknown): ErrorCode | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" && Object.hasOwn(REFUSED, error.code)
    ? REFUSED[error.code]
    : undefined;
}
