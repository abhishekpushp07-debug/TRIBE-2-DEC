// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { CONTROLLERS as COMPARE, OPERATIONS as COMPARES } from "./compare-parts";
import { OPERATIONS as HOME } from "./contract";
import { StudioFindController } from "./find";
import { StudioHomeController } from "./home";

export const CONTROLLERS: Controllers = [
  StudioHomeController,
  StudioFindController,
  ...COMPARE, //
];
export const OPERATIONS: readonly Operation[] = [
  ...HOME,
  ...COMPARES, //
];
