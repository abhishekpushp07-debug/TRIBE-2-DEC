// Reports (VD-701): signed in or not, one receipt after the save, and a public look at the state alone.
import { Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ReportInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { type Operation, signedIn } from "../shared";
import { type Filed, save } from "./intake";
import { bodyOf, keyOf, listOf, obj, operation, text } from "./kit";

const RECEIPT = /^R[0-9A-HJKMNP-TV-Z]{16}$/u;
const REFUSED = {
  conflict: "IDEMPOTENCY_CONFLICT",
  category: "VALIDATION_FAILED",
  unknown: "NOT_FOUND",
  limited: "RATE_LIMITED",
  unavailable: "INTAKE_UNAVAILABLE",
} as const;
function reply(res: Response, filed: Filed): void {
  if (filed.outcome === "filed" || filed.outcome === "replayed") {
    res.status(201).json({ receipt: filed.receipt });
    return;
  }
  const issues = [{ path: "category", code: "unknown" }];
  const wait = { "retry-after": String(filed.wait ?? 0) };
  const extra = filed.outcome === "category" ? { issues } : {};
  sendProblem(res, REFUSED[filed.outcome], extra, filed.outcome === "limited" ? wait : {});
}

@Controller("api/v1")
export class ReportsController {
  @Post("public/reports") async file(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (keyOf(req, res) === null) return;
    const input = bodyOf(ReportInput, req, res);
    if (input !== null) reply(res, await save(req, res, input));
  }

  @Get("public/reports/:receipt") async state(
    @Param("receipt") receipt: string,
    @Res() res: Response,
  ): Promise<void> {
    const found = RECEIPT.test(receipt)
      ? await db().query<{ state: string | null }>("select app.report_state($1) as state", [
          receipt,
        ])
      : null;
    const state = found?.rows[0]?.state ?? null;
    if (state === null) sendProblem(res, "NOT_FOUND");
    else res.status(200).json({ state });
  }

  @Get("me/reports") async mine(@Res() res: Response): Promise<void> {
    const session = signedIn(res);
    if (session === null) return;
    const { rows } = await withActor(db(), session.ctx, (c) =>
      c.query(
        `select receipt, category, app.report_state(receipt) as state, created_at as "createdAt"
        from app.reports where reporter_id = $1 order by created_at desc limit 50`,
        [session.accountId],
      ),
    );
    res.status(200).json({ items: rows });
  }
}

const STATE = { type: "string", enum: ["received", "in_review", "decided"] };
export const reportOperations: readonly Operation[] = [
  operation({
    route: "post /api/v1/public/reports",
    id: "fileReport",
    summary: "Report a drama, episode, channel, comment, account or the service; signed in or not",
    input: ReportInput,
    keyed: true,
    status: 201,
    output: obj({ receipt: text }),
    refuses: [
      "VALIDATION_FAILED",
      "IDEMPOTENCY_KEY_REQUIRED",
      "NOT_FOUND",
      "IDEMPOTENCY_CONFLICT",
      "INTAKE_UNAVAILABLE",
    ],
  }),
  operation({
    route: "get /api/v1/public/reports/{receipt}",
    id: "getReportState",
    summary: "The state of a report, by its receipt",
    output: obj({ state: STATE }),
    refuses: ["NOT_FOUND"],
  }),
  operation({
    route: "get /api/v1/me/reports",
    id: "listMyReports",
    summary: "The caller's own reports, newest first",
    output: listOf(obj({ receipt: text, category: text, state: STATE, createdAt: text })),
    refuses: [],
  }),
];
