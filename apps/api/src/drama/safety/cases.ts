// The staff's list of cases (VD-702): what is due first, one owner, one decision.
import { Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  CaseClaimInput,
  CaseDecideInput,
  CaseOpenInput,
  CaseOutsideInput,
} from "@tribe/validators";
import type { Operation } from "../shared";
import { unseal } from "./contact";
import { bodyOf, idAndBody, idParam, listOf, obj, operation, text, whole, yes } from "./kit";
import { allRows, asStaff, oneRow } from "./staff";

const LIST = `select c.id, c.target_kind as kind, c.target_id as "targetId", c.category, c.sealed, c.state, c.version, c.reports,
    c.owner_id is not null as owned, coalesce(c.owner_id = app.me(), false) as mine, c.due_at as "dueAt", c.acknowledge_by as "acknowledgeBy",
    array(select a.kind from app.case_alerts a where a.case_id = c.id order by a.at) as alerts
  from app.cases c where c.state in ('open', 'acknowledged', 'appealed') order by c.sealed desc, c.due_at, c.id limit 100`;

interface File {
  reports: { receipt: string; contact: string | null }[];
  claims: { receipt: string; claimant: string }[];
}
/** What stands beside a claim: its sender's record, and the creator's answer, sealed for the notice it was given to. */
interface Beside {
  receipt: string;
  answer: string | null;
  notice: string | null;
}
const open = (box: string, row: string): string => unseal(Buffer.from(box, "base64"), row);
function besideOf(receipt: string, all: Beside[]): object {
  const { answer = null, notice = null, ...record } = all.find((x) => x.receipt === receipt) ?? {};
  return { ...record, answer: answer === null || notice === null ? null : open(answer, notice) };
}
/** Whom a report concerns and how to reach its sender, as intake.ts sealed it. */
function personOf(box: string | null, receipt: string): object {
  const known: unknown = box === null ? null : JSON.parse(open(box, receipt));
  return { contact: null, about: null, ...(typeof known === "object" ? known : {}) };
}
/** The sealed names and addresses, opened for the one who may read this case. */
const readable = (file: File, beside: Beside[]): object => ({
  ...file,
  reports: file.reports.map((r) => ({ ...r, ...personOf(r.contact, r.receipt) })),
  claims: file.claims.map((c) => ({
    ...c,
    ...besideOf(c.receipt, beside),
    claimant: open(c.claimant, c.receipt),
  })),
});

const DECIDE = `select abs(v) as version, v < 0 as waits from app.case_decide($1, $2, $3, $4) v`;

@Controller("api/v1/staff/cases")
export class CasesController {
  @Get() async list(@Res() res: Response): Promise<void> {
    await asStaff(res, "listCases", allRows(LIST));
  }

  @Post() async open(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(CaseOpenInput, req, res);
    if (input === null) return;
    const args = [input.kind, input.id, input.category];
    await asStaff(res, "openCase", oneRow("select app.case_open($1, $2, $3) as id", args));
  }

  @Get(":id") async file(@Param("id") id: string, @Res() res: Response): Promise<void> {
    if (!idParam(id, res)) return;
    await asStaff(res, "getCase", async (c) => {
      const sql = "select app.case_file($1) as file, app.case_statement($1) as statement";
      const { rows } = await c.query<{ file: File; statement: object | null }>(sql, [id]);
      const beside = await c.query<Beside>("select * from app.case_claims($1)", [id]);
      const [row] = rows;
      return row ? { ...readable(row.file, beside.rows), statement: row.statement } : null;
    });
  }

  @Post(":id/claim") async claim(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(CaseClaimInput, req, res);
    if (given === null) return;
    const { id, input } = given;
    await asStaff(
      res,
      "claimCase",
      oneRow("select app.case_claim($1, $2) as version", [id, input.version]),
    );
  }

  @Post(":id/decide") async decide(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(CaseDecideInput, req, res);
    if (given === null) return;
    const { id, input } = given;
    const args = [id, input.version, input.decision, input.strike];
    await asStaff(res, "decideCase", oneRow(DECIDE, args));
  }

  @Post(":id/outside") async outside(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(CaseOutsideInput, req, res);
    if (given === null) return;
    const { id, input } = given;
    const args = [id, input.version, input.state];
    await asStaff(
      res,
      "outsideCase",
      oneRow("select app.case_outside($1, $2, $3) as version", args),
    );
  }
}

const words = { type: "array", items: text };
const CARD = obj({
  id: text,
  kind: text,
  targetId: text,
  category: text,
  sealed: yes,
  state: text,
  version: whole,
  reports: whole,
  owned: yes,
  mine: yes,
  dueAt: text,
  acknowledgeBy: text,
  alerts: words,
});
const VERSION = obj({ version: whole });
/** waits: a second senior has to say yes. */
const DECIDED = obj({ version: whole, waits: yes });
const step = (name: string, summary: string, input: typeof CaseClaimInput): Operation =>
  operation({
    route: `post /api/v1/staff/cases/{id}/${name}`,
    id: `${name}Case`,
    summary,
    input,
    output: name === "decide" ? DECIDED : VERSION,
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED", "REVISION_CHANGED"],
  });
export const caseOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/cases",
    id: "listCases",
    summary: "Staff: open cases, child safety first, then what is due first",
    output: listOf(CARD),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/cases",
    id: "openCase",
    summary: "Staff: open a case without a report, for a court order",
    input: CaseOpenInput,
    status: 201,
    output: obj({ id: text }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "get /api/v1/staff/cases/{id}",
    id: "getCase",
    summary:
      "Staff: one case with its reports and what the creator stated about a real person; every reading is written down",
    output: { type: "object" },
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
  step("claim", "Staff: take the case; the version stops a second reviewer", CaseClaimInput),
  step("decide", "Staff: the one decision, by the owner of the case", CaseDecideInput),
  step("outside", "Child safety: the report to the authorities", CaseOutsideInput),
];
