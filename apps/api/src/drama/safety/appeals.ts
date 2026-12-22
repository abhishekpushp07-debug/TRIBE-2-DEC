// The second reader (VD-707): one appeal at a time, never one the caller had a part in. The database refuses that and writes it down.
import { Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AppealDecideInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { idAndBody, idParam, listOf, obj, operation, text } from "./kit";
import { type Work, allRows, asStaff } from "./staff";

/** Work of one function whose JSON is the answer. */
const answerOf =
  (call: string, args: readonly unknown[] = []): Work =>
  async (c) => {
    const { rows } = await c.query<{ out: object | null }>(`select ${call} as out`, [...args]);
    return rows[0]?.out ?? null;
  };

@Controller("api/v1/staff/appeals")
export class AppealsController {
  @Get() async list(@Res() res: Response): Promise<void> {
    await asStaff(res, "listAppeals", allRows("select * from app.appeal_list()"));
  }

  @Post("next") async next(@Res() res: Response): Promise<void> {
    await asStaff(res, "takeNextAppeal", answerOf("app.appeal_take()"));
  }

  @Get(":id") async open(@Param("id") id: string, @Res() res: Response): Promise<void> {
    if (!idParam(id, res)) return;
    await asStaff(res, "getAppeal", answerOf("app.appeal_open($1)", [id]));
  }

  @Post(":id/take") async take(@Param("id") id: string, @Res() res: Response): Promise<void> {
    if (!idParam(id, res)) return;
    await asStaff(res, "takeAppeal", answerOf("app.appeal_take($1)", [id]));
  }

  @Post(":id/decide") async decide(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(AppealDecideInput, req, res);
    if (given === null) return;
    const { id, input } = given;
    const higher = input.outcome === "rated" ? [input.rating, input.descriptors] : [null, null];
    const args = [id, input.outcome, ...higher];
    await asStaff(res, "decideAppeal", answerOf("app.appeal_decide($1, $2, $3, $4)", args));
  }
}

const maybe = { type: ["string", "null"] };
/** about: the kind of the notice it answers, or report. */
const APPEAL = {
  id: text,
  about: text,
  caseId: maybe,
  kind: text,
  targetId: text,
  category: text,
  createdAt: text,
  dueAt: text,
  takenUntil: maybe,
};
const CARD = obj({ ...APPEAL, text: maybe, rating: maybe, ratingBefore: maybe });
const REFUSES = ["FORBIDDEN", "SAME_REVIEWER", "NOT_FOUND"] as const;
export const appealOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/appeals",
    id: "listAppeals",
    summary: "Staff: open appeals the caller may decide, what is due first; opening one is logged",
    output: listOf(obj(APPEAL)),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/appeals/next",
    id: "takeNextAppeal",
    summary:
      "Staff: the next appeal, for the caller alone during 15 minutes; 404 when none is left",
    output: CARD,
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "get /api/v1/staff/appeals/{id}",
    id: "getAppeal",
    summary: "Staff: one appeal with its words; every reading is written down",
    output: CARD,
    refuses: REFUSES,
  }),
  operation({
    route: "post /api/v1/staff/appeals/{id}/take",
    id: "takeAppeal",
    summary: "Staff: take this appeal; nobody else can take or decide it for 15 minutes",
    output: CARD,
    refuses: [...REFUSES, "MOVE_REFUSED"],
  }),
  operation({
    route: "post /api/v1/staff/appeals/{id}/decide",
    id: "decideAppeal",
    summary:
      "Staff: keep the decision, end exactly what it did, or bring hidden content back with a higher age rating; caseId is the new case of a report that was right",
    input: AppealDecideInput,
    output: obj({ outcome: text, caseId: maybe }),
    refuses: ["VALIDATION_FAILED", ...REFUSES, "MOVE_REFUSED"],
  }),
];
