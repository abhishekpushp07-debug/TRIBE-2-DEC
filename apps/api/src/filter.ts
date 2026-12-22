import { randomInt } from "node:crypto";
import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from "@nestjs/common";
import type { Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { log } from "./log";
import { Refused, sendProblem } from "./problem";

// Nobody answered in time: no free connection, a time limit, a deadlock that was broken, a name without an address, or a
// database that is starting, stopping or only reading after a failover. The same request can succeed in a moment, so it is a 503 to retry and never a 500.
const BUSY_CODES = new Set(["40P01", "55P03", "57014", "57P01", "57P02", "57P03", "53300", "08000", "08003", "08006",
  "25006", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EPIPE", "ENOTFOUND", "EAI_AGAIN"]);
const BUSY_TEXTS = new Set(["timeout exceeded when trying to connect", "Query read timeout", "timeout expired",
  "Connection terminated", "Connection terminated unexpectedly", "Connection terminated due to connection timeout"]);
function databaseBusy(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return BUSY_TEXTS.has(error.message) || BUSY_CODES.has(String((error as { code?: unknown }).code));
}
// What is done to a creator is written into these tables in the same step (VD-706). When they take no row, the act did not happen.
const NOTICE_TABLES = new Set(["notices", "inbox"]);
const untold = (error: unknown): boolean =>
  error instanceof Error && "table" in error && NOTICE_TABLES.has(String(error.table));
// Framework payloads can contain submitted values. Only the catalogue supplies public details.
function classify(error: unknown): ErrorCode {
  if (!(error instanceof HttpException)) return "INTERNAL";
  switch (error.getStatus()) {
    case 400:
      return "VALIDATION_FAILED";
    case 401:
      return "NOT_AUTHENTICATED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    default:
      return "INTERNAL";
  }
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (error instanceof Refused) return sendProblem(res, error.code, error.extra);
    // One to five seconds, at random, so a crowd does not come back in the same second.
    if (databaseBusy(error)) return sendProblem(res, "DB_UNAVAILABLE", {}, { "retry-after": String(randomInt(1, 6)) });
    const code = untold(error) ? "NOTICE_UNAVAILABLE" : classify(error);
    if (code === "INTERNAL") {
      log("error", { correlationId: res.locals.correlationId, error: code });
    }
    sendProblem(res, code);
  }
}
