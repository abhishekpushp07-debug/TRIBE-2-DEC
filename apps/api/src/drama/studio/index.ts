// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { CompareController } from "./compare";
import { COMPARE } from "./compare-contract";
import { EarningsController } from "./earnings";
import { EARNINGS } from "./earnings-contract";
import { SalesController } from "./sales";
import { UsualController } from "./usual";

export const CONTROLLERS: Controllers = [
  CompareController,
  UsualController,
  EarningsController,
  SalesController,
];
export const OPERATIONS: readonly Operation[] = [
  ...COMPARE,
  ...EARNINGS, //
];
