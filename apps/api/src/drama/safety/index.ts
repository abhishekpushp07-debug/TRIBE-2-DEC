// Reports, cases, restrictions, rights and legal clocks (VD phase 7).
import type { Controllers, Operation } from "../shared";
import { CasesController, caseOperations } from "./cases";
import { ReportsController, reportOperations } from "./reports";
import { RestrictionsController, restrictionOperations } from "./restrictions";

export const CONTROLLERS: Controllers = [
  ReportsController,
  CasesController,
  RestrictionsController,
];
export const OPERATIONS: readonly Operation[] = [
  ...reportOperations,
  ...caseOperations,
  ...restrictionOperations,
];
