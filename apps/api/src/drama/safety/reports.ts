// Reports (VD-701): signed in or not, one ticket after the save, and a look at the state for whoever holds its code.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ReportInput, TicketInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { fileReport } from "./intake";
import { bodyOf, keyOf, listOf, obj, operation, sending, text } from "./kit";
import { allRows, asMember } from "./staff";
import { forHolder } from "./ticket";

const MINE = `select r.receipt, r.category, s.state, s.result, s."dueAt", r.created_at as "createdAt"
  from app.reports r cross join lateral app.report_state(r.receipt) s
  where r.reporter_id = app.me() order by r.created_at desc limit 50`;
@Controller("api/v1")
export class ReportsController {
  @Post("public/reports") async file(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (keyOf(req, res) === null) return;
    const input = bodyOf(ReportInput, req, res);
    if (input !== null) await fileReport(req, res, input);
  }

  /** A POST, so that the code never stands in an address or a log. */
  @Post("public/reports/state") async state(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const out = await forHolder(req, res, "select * from app.report_state($1)");
    if (out !== null) res.status(200).json(out);
  }

  @Get("me/reports") async mine(@Res() res: Response): Promise<void> {
    await asMember(res, allRows(MINE));
  }
}

const STATE = {
  state: { type: "string", enum: ["received", "in_review", "decided"] },
  result: { type: ["string", "null"], enum: ["kept", "removed", "labelled", "answered", null] },
  dueAt: text,
};
export const reportOperations: readonly Operation[] = [
  sending({
    route: "post /api/v1/public/reports",
    id: "fileReport",
    summary:
      "Report a drama, episode, channel, comment, post, account or the service; signed in or not",
    input: ReportInput,
  }),
  operation({
    route: "post /api/v1/public/reports/state",
    id: "getReportState",
    summary: "The state of a report, for whoever holds its number and its code",
    input: TicketInput,
    output: obj(STATE),
    refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
  }),
  operation({
    route: "get /api/v1/me/reports",
    id: "listMyReports",
    summary: "The caller's own reports, newest first",
    output: listOf(obj({ receipt: text, category: text, ...STATE, createdAt: text })),
    refuses: [],
  }),
];
