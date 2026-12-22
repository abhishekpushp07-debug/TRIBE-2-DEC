// The second reader (VD-707): the list never shows an appeal to the person who decided first, and the database refuses them.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AppealDecideInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { idAndBody, listOf, obj, operation, text, yes } from "./kit";
import { allRows, asStaff, oneRow } from "./staff";

@Controller("api/v1/staff/appeals")
export class AppealsController {
  @Get() async list(@Res() res: Response): Promise<void> {
    await asStaff(res, "listAppeals", allRows("select * from app.appeal_list()"));
  }

  @Post(":id/decide") async decide(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(AppealDecideInput, req, res);
    if (given === null) return;
    const { id, input } = given;
    const work = oneRow("select app.appeal_decide($1, $2) as done", [id, input.outcome]);
    await asStaff(res, "decideAppeal", work);
  }
}

const APPEAL = obj({
  id: text,
  caseId: text,
  kind: text,
  targetId: text,
  category: text,
  createdAt: text,
  dueAt: text,
});
export const appealOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/appeals",
    id: "listAppeals",
    summary: "Staff: open appeals the caller may decide; the words are in the case",
    output: listOf(APPEAL),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/appeals/{id}/decide",
    id: "decideAppeal",
    summary:
      "Staff: keep the decision, or take back that removal with its strike, or that AI label",
    input: AppealDecideInput,
    output: obj({ done: yes }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"],
  }),
];
