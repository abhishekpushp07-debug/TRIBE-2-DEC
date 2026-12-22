// Everything staff do: cases, restrictions, appeals, corrections, and who may do it.
import { AppealsController, appealOperations } from "./appeals";
import { CasesController, caseOperations } from "./cases";
import { CorrectionsController, correctionOperations } from "./corrections";
import { GrievanceController, grievanceOperations } from "./grievance";
import { RestrictionsController, restrictionOperations } from "./restrictions";
import { staffOperations } from "./staff-contract";
import { StaffController } from "./staff-roles";
import { SupportController, supportOperations } from "./support";

export const DESK = [
  CasesController,
  RestrictionsController,
  StaffController,
  AppealsController,
  CorrectionsController,
  GrievanceController,
  SupportController,
];
export const deskOperations = [
  ...caseOperations,
  ...restrictionOperations,
  ...staffOperations,
  ...appealOperations,
  ...correctionOperations,
  ...grievanceOperations,
  ...supportOperations,
];
