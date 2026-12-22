// VD-320: the small code on a locked episode. A filmed screen shows it; staff who hold a case about the drama ask here which
// play it was. The code itself is chance: it says nothing about anybody.
import { randomInt } from "node:crypto";
import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { idParam, obj, operation, text } from "../safety/kit";
import { asStaff, oneRow } from "../safety/staff";

/** Without 0 O 1 I 2 Z 5 S: 482 million codes, so a code that was drawn is free for a long time to come. */
const SIGNS = "346789ABCDEFGHJKLMNPQRTUVWXY";
const draw = (): string =>
  Array.from({ length: 6 }, () => SIGNS.charAt(randomInt(SIGNS.length))).join("");
/** The database takes the first that nobody has. */
export const codes = (): string[] => Array.from({ length: 20 }, draw);

const FIND = `select from_at as "from", seen_at as until, drama_id as "dramaId", account_id as "accountId" from app.find_play($1, $2)`;

@Controller("api/v1/staff/cases")
export class MarkController {
  @Get(":id/plays/:code") async find(
    @Param("id") id: string,
    @Param("code") code: string,
    @Res() res: Response,
  ): Promise<void> {
    if (idParam(id, res)) await asStaff(res, "findPlay", oneRow(FIND, [id, code.toUpperCase()]));
  }
}

export const findPlay = operation({
  route: "get /api/v1/staff/cases/{id}/plays/{code}",
  id: "findPlay",
  summary: "Staff with this case: the play that showed a code; every look is written down",
  output: obj({
    from: text,
    until: text,
    dramaId: text,
    accountId: { type: ["string", "null"] },
  }),
  refuses: ["FORBIDDEN", "NOT_FOUND"],
});
