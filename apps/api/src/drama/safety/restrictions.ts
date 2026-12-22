// What staff do to a restriction by hand (VD-703, VD-704): lift one, look at the sealed files, keep something for a court.
import { Controller, Delete, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { LegalHoldInput, LiftInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { bodyOf, idParam, listOf, obj, operation, text, yes } from "./kit";
import { allRows, asStaff, oneRow } from "./staff";

const FILES = `select id, kind, episode_id as "episodeId", state, sha256, object_key as "objectKey", package
  from app.case_files($1)`;

@Controller("api/v1/staff")
export class RestrictionsController {
  @Get("cases/:id/files") async files(
    @Param("id") id: string,
    @Res() res: Response,
  ): Promise<void> {
    if (idParam(id, res)) await asStaff(res, "listCaseFiles", allRows(FILES, [id]));
  }

  @Post("restrictions/:id/lift") async lift(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const [id, input] = [String(req.params.id), bodyOf(LiftInput, req, res)];
    if (input === null || !idParam(id, res)) return;
    await asStaff(
      res,
      "liftRestriction",
      oneRow("select app.restriction_lift($1, $2) as lifted", [id, input.why]),
    );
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
export const restrictionOperations: readonly Operation[] = [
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
