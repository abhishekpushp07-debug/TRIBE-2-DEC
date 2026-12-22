// Everything staff do: cases, restrictions, appeals, corrections, and who may do it.
import type { Controllers, Operation } from "../shared";
import { AppealsController, appealOperations } from "./appeals";
import { CasesController, caseOperations } from "./cases";
import { CorrectionsController, correctionOperations } from "./corrections";
import { GrievanceController, grievanceOperations } from "./grievance";
import { RestrictionsController, restrictionOperations } from "./restrictions";
import { staffOperations } from "./staff-contract";
import { StaffController } from "./staff-roles";

export const DESK: Controllers = [
  CasesController,
  RestrictionsController,
  StaffController,
  AppealsController,
  CorrectionsController,
  GrievanceController,
];
export const deskOperations: readonly Operation[] = [
  ...caseOperations,
  ...restrictionOperations,
  ...staffOperations,
  ...appealOperations,
  ...correctionOperations,
  ...grievanceOperations,
];
