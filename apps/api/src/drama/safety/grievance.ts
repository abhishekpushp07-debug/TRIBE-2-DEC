// VD-724. The officer a complaint goes to, from configuration alone, so the page stands while the database is down; and the
// monthly report the law asks us to publish. A complaint itself is a report about the service: POST public/reports.
import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { loadConfig } from "@tribe/policy";
import { sendProblem } from "../../problem";
import type { Operation } from "../shared";
import { obj, operation, text, whole } from "./kit";
import { asStaff, oneRow } from "./staff";

const REPORT = `select r.* from jsonb_to_record(app.monthly_report(coalesce(($1 || '-01')::date, date_trunc('month', now() at time zone 'Asia/Kolkata')::date))) as r(month text, reports int, cases jsonb, orders int,
  "foundByMachine" int, appeals int, overturned int, claims int, returned int, late jsonb)`;

const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/u;

@Controller("api/v1")
export class GrievanceController {
  @Get("public/grievance") officer(@Res() res: Response): void {
    const cfg = loadConfig("api");
    const { GRIEVANCE_NAME: name, GRIEVANCE_EMAIL: email } = cfg;
    if (name === "" || email === "") {
      sendProblem(res, "INTAKE_UNAVAILABLE");
      return;
    }
    const [phone, address] = [cfg.GRIEVANCE_PHONE, cfg.GRIEVANCE_ADDRESS];
    res.status(200).json({ name, email, phone, address, acknowledgeHours: 24, decideDays: 7 });
  }

  @Get("staff/monthly-report") async month(
    @Query("month") month: unknown,
    @Res() res: Response,
  ): Promise<void> {
    if (month !== undefined && !(typeof month === "string" && MONTH.test(month))) {
      sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "month", code: "invalid" }] });
      return;
    }
    await asStaff(res, "getMonthlyReport", oneRow(REPORT, [month ?? null]));
  }
}

const COUNTS = obj({
  category: text,
  opened: whole,
  decided: whole,
  removed: whole,
  labelled: whole,
  late: whole,
});
const LATE = obj({
  id: text,
  category: text,
  dueAt: text,
  decidedAt: { type: ["string", "null"] },
});
export const grievanceOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/public/grievance",
    id: "getGrievanceOfficer",
    summary: "The grievance officer, how to write, and how long an answer takes",
    output: obj({
      name: text,
      email: text,
      phone: text,
      address: text,
      acknowledgeHours: whole,
      decideDays: whole,
    }),
    refuses: ["INTAKE_UNAVAILABLE"],
  }),
  operation({
    route: "get /api/v1/staff/monthly-report",
    id: "getMonthlyReport",
    summary:
      "Staff: what came in and what was done in one month (?month=2026-12, else the present one), late cases named",
    output: obj({
      month: text,
      reports: whole,
      cases: { type: "array", items: COUNTS },
      orders: whole,
      foundByMachine: whole,
      appeals: whole,
      overturned: whole,
      claims: whole,
      returned: whole,
      late: { type: "array", items: LATE },
    }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
];
