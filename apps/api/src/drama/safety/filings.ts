// The reports to the authorities (VD-715.08): what is owed, what is late, and the sheet for one of them. Child safety role only.
import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { loadConfig } from "@tribe/policy";
import { Identity } from "../../identity/api";
import type { Operation } from "../shared";
import { idParam, listOf, obj, operation, text, yes } from "./kit";
import { type Facts, type Said, sheet } from "./sheet";
import { allRows, asStaff } from "./staff";

const OWED = `select c.id, c.target_kind as kind, c.target_id as "targetId", c.outside as state, c.decided_at as "decidedAt",
    c.outside_due as "dueAt", c.outside_due < now() as late
  from app.cases c where c.sealed and c.outside in ('to_assess', 'to_file') and c.outside_due is not null
  order by c.outside_due, c.id limit 100`;

interface Known extends Omit<Facts, "id" | "url" | "profile" | "person"> {
  dramaId: string | null;
  person: Facts["person"] & { phone: string | null };
}
/** A number that no key of today opens is one line that says so; the sheet itself is always there. */
function opened(phone: string): Said {
  try {
    return new Identity(loadConfig("api").AUTH_PEPPER).phone(phone);
  } catch {
    return { fill: "sealed with a key that is gone" };
  }
}
/** What the database knows, with the number opened and the addresses at which a guest saw it. */
function facts(id: string, known: Known, host: string): Facts {
  const { person, dramaId } = known;
  const at = (path: string, name: string | null) =>
    name === null ? null : `${host}/api/v1/public/${path}/${name}`;
  const phone = person.phone === null ? null : opened(person.phone);
  const [url, profile] = [at("dramas", dramaId), at("channels", person.handle)];
  return { ...known, id, url, profile, person: { ...person, phone } };
}

@Controller("api/v1/staff")
export class FilingsController {
  @Get("filings") async list(@Res() res: Response): Promise<void> {
    await asStaff(res, "listFilings", allRows(OWED));
  }

  @Get("cases/:id/filing") async one(
    @Param("id") id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (!idParam(id, res)) return;
    await asStaff(res, "getFiling", async (c) => {
      const sql = "select app.case_filing($1) as known";
      const known = (await c.query<{ known: Known | null }>(sql, [id])).rows[0]?.known;
      const host = `${req.protocol}://${req.get("host") ?? ""}`;
      return known ? { routes: sheet(facts(id, known, host)) } : null;
    });
  }
}

const CARD = obj({
  id: text,
  kind: text,
  targetId: text,
  state: { type: "string", enum: ["to_assess", "to_file"] },
  decidedAt: { type: ["string", "null"] },
  dueAt: text,
  late: yes,
});
const FIELD = obj({ field: text, value: text, fill: text }, ["field"]);
const ROUTE = obj({ route: text, address: text, fields: { type: "array", items: FIELD } });
export const filingOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/filings",
    id: "listFilings",
    summary: "Child safety: decided cases without a report to the authorities, the oldest first",
    output: listOf(CARD),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "get /api/v1/staff/cases/{id}/filing",
    id: "getFiling",
    summary: "Child safety: every field the forms ask for; each reading is written down",
    output: obj({ routes: { type: "array", items: ROUTE } }),
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
];
