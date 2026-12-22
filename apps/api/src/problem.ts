// RFC 9457 problem responses (P002 G). Every error is application/problem+json with type, title, status, code and
// correlationId. Extra members never contain submitted values.
import type { Response } from "express";
import { ERROR_CODES, problemType, type ErrorCode } from "@tribe/policy";
export function sendProblem(res: Response, code: ErrorCode, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): void {
  const { status, title, link }: { status: number; title: string; link?: string } = ERROR_CODES[code];
  const correlationId = String(res.locals.correlationId ?? "");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.status(status).type("application/problem+json").send(JSON.stringify({ type: problemType(code), title, status, code, correlationId, link, ...extra }));
}
/** Thrown inside a command's effect to say no: the transaction rolls back and the filter answers with this problem. */
export class Refused extends Error {
  override name = "Refused";
  readonly code: ErrorCode;
  readonly extra: Record<string, unknown>;
  constructor(code: ErrorCode, extra: Record<string, unknown> = {}) { super(code); this.code = code; this.extra = extra; }
}
