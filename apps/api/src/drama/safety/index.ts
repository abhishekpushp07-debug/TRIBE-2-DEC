// Reports, cases, restrictions, rights and legal clocks (VD phase 7).
import type { Controllers, Operation } from "../shared";
import { ClaimsController } from "./claims";
import { DESK, deskOperations } from "./desk";
import { MINE, mineOperations } from "./mine";
import { NamesController, nameOperations } from "./names";
import { ReportsController, reportOperations } from "./reports";
import { RightsController } from "./rights";
import { rightsOperations } from "./rights-contract";

export const CONTROLLERS: Controllers = [
  ...DESK,
  ...MINE,
  ReportsController,
  ClaimsController,
  RightsController,
  NamesController,
];
export const OPERATIONS: readonly Operation[] = [
  ...reportOperations,
  ...deskOperations,
  ...mineOperations,
  ...rightsOperations,
  ...nameOperations,
];
