// What staff enter or put right without removing anything (VD-705, VD-713, VD-716): an order, the AI label, the age rating.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { LabelInput, OrderInput, RatingInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { bodyOf, idAndBody, obj, operation, text, yes } from "./kit";
import { asStaff, oneRow, seenAt } from "./staff";

@Controller("api/v1/staff")
export class CorrectionsController {
  @Post("orders") async order(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(OrderInput, req, res);
    if (input === null) return;
    const sql = `select case_id as "caseId", missing from app.order_enter($1)`;
    await asStaff(res, "enterOrder", oneRow(sql, [input]));
  }

  @Post("dramas/:id/label") async label(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(LabelInput, req, res);
    if (given === null) return;
    const { ai, reason, place } = given.input;
    const work = oneRow("select app.staff_label($1, $2, $3) as done", [given.id, ai, reason]);
    await asStaff(res, "labelDrama", seenAt(place, work));
  }

  @Post("dramas/:id/rating") async rate(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(RatingInput, req, res);
    if (given === null) return;
    const { rating, descriptors, place } = given.input;
    const args = [given.id, rating, descriptors];
    const work = oneRow("select app.staff_rate($1, $2, $3) as done", args);
    await asStaff(res, "rateDrama", seenAt(place, work));
  }
}

const DONE = obj({ done: yes });
export const correctionOperations: readonly Operation[] = [
  operation({
    route: "post /api/v1/staff/orders",
    id: "enterOrder",
    summary: "Staff: an order of a court or officer; 3 hours from its arrival, missing parts named",
    input: OrderInput,
    status: 201,
    output: obj({ caseId: text, missing: { type: "array", items: text } }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/staff/dramas/{id}/label",
    id: "labelDrama",
    summary: "Staff: put the AI label on, or take a wrong one off; the creator is told",
    input: LabelInput,
    output: DONE,
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/staff/dramas/{id}/rating",
    id: "rateDrama",
    summary: "Staff: set the age rating; the creator cannot go below it",
    input: RatingInput,
    output: DONE,
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND"],
  }),
];
