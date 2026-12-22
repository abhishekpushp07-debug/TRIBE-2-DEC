import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from "@nestjs/common";
import type { Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { log } from "./log";
import { sendProblem } from "./problem";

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
    const code = classify(error);
    if (code === "INTERNAL") {
      log("error", { correlationId: res.locals.correlationId, error: code });
    }
    sendProblem(res, code);
  }
}
