// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { CompareController } from "./compare";
import { COMPARE } from "./compare-contract";
import { UsualController } from "./usual";

export const CONTROLLERS: Controllers = [
  CompareController,
  UsualController, //
];
export const OPERATIONS: readonly Operation[] = [
  ...COMPARE, //
];
