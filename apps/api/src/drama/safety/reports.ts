// Reports (VD-701): signed in or not, one ticket after the save, and a look at the state for whoever holds its code.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ReportInput, TicketInput } from "@tribe/validators";
import { sendProblem } from "../../problem";
import type { Operation } from "../shared";
import { type Filed, save, stateOf, ticketOf } from "./intake";
import { bodyOf, keyOf, listOf, obj, operation, text } from "./kit";
import { allRows, asMember } from "./staff";

const MINE = `select r.receipt, r.category, s.state, s.result, s."dueAt", r.created_at as "createdAt"
  from app.reports r cross join lateral app.report_state(r.receipt) s
  where r.reporter_id = app.me() order by r.created_at desc limit 50`;
const REFUSED = {
  filed: "INTAKE_UNAVAILABLE",
  replayed: "INTAKE_UNAVAILABLE",
  conflict: "IDEMPOTENCY_CONFLICT",
  category: "VALIDATION_FAILED",
  unknown: "NOT_FOUND",
  limited: "RATE_LIMITED",
  unavailable: "INTAKE_UNAVAILABLE",
} as const;
function reply(res: Response, filed: Filed): void {
  const { receipt } = filed;
  if (receipt !== null && (filed.outcome === "filed" || filed.outcome === "replayed")) {
    res.status(201).json(ticketOf(receipt, filed.due));
    return;
  }
  const refused = REFUSED[filed.outcome];
  const issues = [{ path: "category", code: "unknown" }];
  const wait = { "retry-after": String(filed.wait ?? 0) };
  const extra = filed.outcome === "category" ? { issues } : {};
  sendProblem(res, refused, extra, filed.outcome === "limited" ? wait : {});
}

@Controller("api/v1")
export class ReportsController {
  @Post("public/reports") async file(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (keyOf(req, res) === null) return;
    const input = bodyOf(ReportInput, req, res);
    if (input !== null) reply(res, await save(req, res, input));
  }

  /** A POST, so that the code never stands in an address or a log. */
  @Post("public/reports/state") async state(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const input = bodyOf(TicketInput, req, res);
    if (input === null) return;
    const state = await stateOf(input.receipt, input.code);
    if (state === null) sendProblem(res, "NOT_FOUND");
    else res.status(200).json(state);
  }

  @Get("me/reports") async mine(@Res() res: Response): Promise<void> {
    await asMember(res, allRows(MINE));
  }
}

const maybe = { type: ["string", "null"] };
const STATE = {
  state: { type: "string", enum: ["received", "in_review", "decided"] },
  result: { type: ["string", "null"], enum: ["kept", "removed", "labelled", "answered", null] },
  dueAt: text,
};
export const reportOperations: readonly Operation[] = [
  operation({
    route: "post /api/v1/public/reports",
    id: "fileReport",
    summary: "Report a drama, episode, channel, comment, account or the service; signed in or not",
    input: ReportInput,
    keyed: true,
    status: 201,
    output: obj({ receipt: text, code: maybe, dueAt: text }),
    refuses: [
      "VALIDATION_FAILED",
      "IDEMPOTENCY_KEY_REQUIRED",
      "NOT_FOUND",
      "IDEMPOTENCY_CONFLICT",
      "INTAKE_UNAVAILABLE",
    ],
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
