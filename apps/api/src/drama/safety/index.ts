// Reports, cases, restrictions, rights and legal clocks (VD phase 7).
import type { Controllers, Operation } from "../shared";
import { CasesController, caseOperations } from "./cases";
import { ReportsController, reportOperations } from "./reports";
import { RestrictionsController, restrictionOperations } from "./restrictions";
import { staffOperations } from "./staff-contract";
import { StaffController } from "./staff-roles";

export const CONTROLLERS: Controllers = [
  ReportsController,
  CasesController,
  RestrictionsController,
  StaffController,
];
export const OPERATIONS: readonly Operation[] = [
  ...reportOperations,
  ...caseOperations,
  ...restrictionOperations,
  ...staffOperations,
];
