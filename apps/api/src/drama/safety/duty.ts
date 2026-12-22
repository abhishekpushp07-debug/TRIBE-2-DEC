// The duty list (VD-707.09): who looks on each day of a month, and who has the night. A month with a short day is refused whole.
import { Controller, Get, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { DutyInput } from "@tribe/validators";
import { sendProblem } from "../../problem";
import type { Operation } from "../shared";
import { bodyOf, listOf, obj, operation, text, whole } from "./kit";
import { allRows, asStaff, oneRow } from "./staff";

const LIST = `select d.day::text, array[d.one, d.two] as reviewers, d.night from app.duty_days d
  where d.day >= $1::date and d.day < $1::date + interval '1 month' order by d.day`;

@Controller("api/v1/staff/duty")
export class DutyController {
  @Get() async list(@Query("month") month: unknown, @Res() res: Response): Promise<void> {
    if (!DutyInput.shape.month.safeParse(month).success) {
      sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "month", code: "invalid" }] });
      return;
    }
    await asStaff(res, "listDuty", allRows(LIST, [`${String(month)}-01`]));
  }

  @Post() async save(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(DutyInput, req, res);
    if (input === null) return;
    const args = [`${input.month}-01`, JSON.stringify(input.days)];
    await asStaff(res, "saveDuty", oneRow("select app.duty_save($1, $2) as days", args));
  }
}

const DAY = obj({ day: text, reviewers: { type: "array", items: text }, night: text });
export const dutyOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/duty",
    id: "listDuty",
    summary: "Staff: who is on duty on each day of a month (?month=2027-02)",
    output: listOf(DAY),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/duty",
    id: "saveDuty",
    summary:
      "Admin: a whole month at once; a day without two different reviewers or a person for the night is named and nothing is saved",
    input: DutyInput,
    output: obj({ days: whole }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
];
