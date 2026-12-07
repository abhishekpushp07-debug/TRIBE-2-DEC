import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import type { Response } from "express";
import { log } from "./log";
import { sendProblem } from "./problem";
// Every unhandled error becomes a problem response; Nest's 404 for an unknown route becomes NOT_FOUND.
@Catch()
export class ProblemFilter implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const status = e instanceof HttpException ? e.getStatus() : 500;
    if (status === 404) return sendProblem(res, "NOT_FOUND");
    log("error", { correlationId: res.locals.correlationId, error: e instanceof Error ? e.message : String(e) });
    sendProblem(res, "INTERNAL");
  }
}
