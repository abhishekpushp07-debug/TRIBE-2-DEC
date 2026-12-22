// VD-117.12 (plan 07): the one page support needs about the person behind a case: given, watched, taken back. app.case_access
// (0110) picks the person and writes down who opened it; the number is nowhere in it.
import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import type { Operation } from "../shared";
import { idParam, obj, operation, text, whole, yes } from "./kit";
import { asStaff } from "./staff";

@Controller("api/v1/staff/cases/:id/access")
export class SupportController {
  @Get() async read(@Param("id") id: string, @Res() res: Response): Promise<void> {
    if (!idParam(id, res)) return;
    await asStaff(res, "getCaseAccess", async (c) => {
      const sql = "select app.case_access($1) as page";
      return (await c.query<{ page: object }>(sql, [id])).rows[0]?.page ?? null;
    });
  }
}

const list = (items: object) => ({ type: "array", items });
const maybe = { type: ["string", "null"] };
const LINE = obj({ at: text, move: text, until: maybe, why: maybe });
const EPISODE = obj({ number: whole, finished: yes, at: text });
const GRANT = obj({
  id: text,
  dramaId: text,
  title: text,
  episode: { type: ["integer", "null"], description: "Null: the whole drama" },
  source: text,
  state: { type: "string", enum: ["open", "later", "ended", "taken_back"] },
  from: text,
  until: maybe,
  takenBackAt: maybe,
  lines: list(LINE),
  watched: list(EPISODE),
});
export const supportOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/cases/{id}/access",
    id: "getCaseAccess",
    summary:
      "Staff: what the person behind a case was given, watched and lost; every opening is written down",
    output: obj({ since: text, status: text, grants: list(GRANT) }),
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
];
