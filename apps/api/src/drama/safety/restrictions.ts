// What staff do to a restriction by hand (VD-703, VD-704): read them all, lift one, look at the sealed files, keep something for a court.
import { Controller, Delete, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { LegalHoldInput, LiftInput, UndoHidesInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { bodyOf, idAndBody, idParam, listOf, obj, operation, text, whole, yes } from "./kit";
import { allRows, asStaff, oneRow } from "./staff";

const FILES = `select id, kind, episode_id as "episodeId", state, sha256, object_key as "objectKey", package
  from app.case_files($1)`;
const HISTORY = "select * from app.hold_history($1, $2)";

@Controller("api/v1/staff")
export class RestrictionsController {
  @Get("cases/:id/files") async files(
    @Param("id") id: string,
    @Res() res: Response,
  ): Promise<void> {
    if (idParam(id, res)) await asStaff(res, "listCaseFiles", allRows(FILES, [id]));
  }

  @Get("holds/:kind/:id") async history(
    @Param("kind") kind: string,
    @Param("id") id: string,
    @Res() res: Response,
  ): Promise<void> {
    if (idParam(id, res)) await asStaff(res, "readHolds", allRows(HISTORY, [kind, id]));
  }

  @Post("restrictions/:id/lift") async lift(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const given = idAndBody(LiftInput, req, res);
    if (given === null) return;
    const { id, input } = given;
    await asStaff(
      res,
      "liftRestriction",
      oneRow("select app.restriction_lift($1, $2) as lifted", [id, input.why]),
    );
  }

  @Post("hides/undo") async undo(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(UndoHidesInput, req, res);
    if (input === null) return;
    const sql = "select app.undo_hides($1) as lifted";
    await asStaff(res, "undoHides", oneRow(sql, [input.caseIds]));
  }

  @Post("legal-holds") async hold(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(LegalHoldInput, req, res);
    if (input === null) return;
    const args = [input.kind, input.id, input.reason, input.reviewOn];
    await asStaff(res, "setLegalHold", oneRow("select app.legal_hold($1, $2, $3, $4) as id", args));
  }

  @Delete("legal-holds/:id") async endHold(
    @Param("id") id: string,
    @Res() res: Response,
  ): Promise<void> {
    if (idParam(id, res))
      await asStaff(res, "endLegalHold", oneRow("select app.legal_hold_end($1) as ended", [id]));
  }
}

const maybe = { type: ["string", "null"] };
const FILE = obj({
  id: text,
  kind: text,
  episodeId: maybe,
  state: text,
  sha256: maybe,
  objectKey: text,
  package: maybe,
});
const HOLD = obj({
  id: text,
  kind: text,
  targetId: text,
  episode: { type: ["integer", "null"] },
  effect: text,
  source: text,
  rule: text,
  parts: { type: ["array", "null"], items: text },
  caseId: maybe,
  sealed: yes,
  by: maybe,
  at: text,
  liftedAt: maybe,
  liftedBy: maybe,
  why: maybe,
});
export const restrictionOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/holds/{kind}/{id}",
    id: "readHolds",
    summary: "Staff: every hold on a thing, under it and over it, oldest first; the look is logged",
    output: listOf(HOLD),
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "get /api/v1/staff/cases/{id}/files",
    id: "listCaseFiles",
    summary: "Staff: the sealed files of a case; every look is written down",
    output: listOf(FILE),
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/staff/restrictions/{id}/lift",
    id: "liftRestriction",
    summary: "Seniors: end one reason; every other reason keeps its hold",
    input: LiftInput,
    output: obj({ lifted: yes }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"],
  }),
  operation({
    route: "post /api/v1/staff/hides/undo",
    id: "undoHides",
    summary: "Seniors: end the first hides of up to 200 cases of one attack; each case stays open",
    input: UndoHidesInput,
    output: obj({ lifted: whole }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/legal-holds",
    id: "setLegalHold",
    summary: "Admins: keep something beyond 180 days, with a review date",
    input: LegalHoldInput,
    status: 201,
    output: obj({ id: text }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "delete /api/v1/staff/legal-holds/{id}",
    id: "endLegalHold",
    summary: "Admins: end a legal hold",
    output: obj({ ended: yes }),
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
];
