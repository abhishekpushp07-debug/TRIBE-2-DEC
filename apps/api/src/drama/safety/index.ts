// Reports, cases, restrictions, rights and legal clocks (VD phase 7).
import type { Controllers, Operation } from "../shared";
import { ReportsController, reportOperations } from "./reports";

export const CONTROLLERS: Controllers = [ReportsController];
export const OPERATIONS: readonly Operation[] = [...reportOperations];
