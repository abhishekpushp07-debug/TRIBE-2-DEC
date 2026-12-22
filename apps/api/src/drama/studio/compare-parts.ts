// The comparison of dramas and episodes, and the pages of earnings (VD-617, VD-622).
import { CompareController } from "./compare";
import { COMPARE } from "./compare-contract";
import { EarningsController } from "./earnings";
import { EARNINGS } from "./earnings-contract";
import { SalesController } from "./sales";
import { UsualController } from "./usual";

export const CONTROLLERS = [
  CompareController,
  UsualController,
  EarningsController,
  SalesController,
];
export const OPERATIONS = [...COMPARE, ...EARNINGS];
